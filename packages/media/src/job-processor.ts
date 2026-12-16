import { providerRegistry } from '@hartitudeh/ai-adapters';
import {
  CreditLedgerService,
  createNotification,
  getSupabaseAdmin,
  query,
  updateGenerationJobStatus,
} from '@hartitudeh/db';
import {
  ProviderRequestError,
  type AspectRatio,
  type VideoResolution,
  type VideoStyle,
} from '@hartitudeh/shared';
import { assembleProjectVideoWithFfmpeg } from './ffmpeg-assembler.ts';
import { fetchFreeBrollAsset } from './free-broll-engine.ts';
import { synthesizeAmbientCommercialBedWav } from './free-music-synth.ts';
import { probeAudioBufferDuration, renderFreeMarketingVideo } from './free-video-engine.ts';
import { synthesizeFreeNeuralVoice } from './free-voice-engine.ts';
import { R2StorageService } from './r2.ts';

export interface GenerationQueuePayload {
  generationJobId: string;
  userId: string;
  projectId?: string | null;
  sceneId?: string | null;
  jobType: string;
  modelSlug?: string;
  input: Record<string, unknown>;
  reservedCredits: number;
}

async function getJobStatus(jobId: string): Promise<string | undefined> {
  if (!process.env.DATABASE_URL) {
    const sb = getSupabaseAdmin();
    if (!sb) return undefined;
    const { data } = await sb.from('generation_jobs').select('status').eq('id', jobId).maybeSingle();
    return data?.status;
  }
  const res = await query<{ status: string }>('SELECT status FROM generation_jobs WHERE id = $1', [jobId]);
  return res.rows[0]?.status;
}

async function updateProjectFields(projectId: string, fields: Record<string, unknown>): Promise<void> {
  if (!process.env.DATABASE_URL) {
    const sb = getSupabaseAdmin();
    if (sb) await sb.from('projects').update(fields).eq('id', projectId);
    return;
  }
  const entries = Object.entries(fields);
  if (entries.length === 0) return;
  const sets = entries.map(([col], i) => `${col} = $${i + 2}`).join(', ');
  await query(`UPDATE projects SET ${sets} WHERE id = $1`, [projectId, ...entries.map(([, v]) => v)]);
}

async function updateSceneFields(sceneId: string, fields: Record<string, unknown>): Promise<void> {
  if (!process.env.DATABASE_URL) {
    const sb = getSupabaseAdmin();
    if (sb) await sb.from('scenes').update(fields).eq('id', sceneId);
    return;
  }
  const entries = Object.entries(fields);
  if (entries.length === 0) return;
  const sets = entries.map(([col], i) => `${col} = $${i + 2}`).join(', ');
  await query(`UPDATE scenes SET ${sets} WHERE id = $1`, [sceneId, ...entries.map(([, v]) => v)]);
}

async function persistMediaAsset(params: {
  userId: string;
  projectId?: string | null;
  assetType: 'video' | 'image' | 'audio';
  fileName: string;
  mimeType: string;
  remoteUrl?: string;
  buffer?: Buffer;
  durationSeconds?: number;
}): Promise<{ id: string; public_url: string; r2_key: string }> {
  let r2Key = `external/${params.userId}/${Date.now()}-${params.fileName}`;
  let publicUrl = params.remoteUrl ?? '';
  let sizeBytes = params.buffer?.byteLength ?? 0;

  const key = R2StorageService.buildObjectKey(params.userId, params.assetType, params.fileName);
  if (params.buffer) {
    const uploaded = await R2StorageService.uploadBuffer({
      key,
      body: params.buffer,
      contentType: params.mimeType,
    });
    r2Key = uploaded.key;
    publicUrl = uploaded.url;
  } else if (params.remoteUrl && (R2StorageService.isConfigured() || R2StorageService.isSupabaseStorageEnabled())) {
    const ingested = await R2StorageService.ingestRemoteUrl({
      remoteUrl: params.remoteUrl,
      key,
      fallbackContentType: params.mimeType,
    });
    r2Key = ingested.key;
    publicUrl = ingested.url;
    sizeBytes = ingested.sizeBytes;
  }

  if (!process.env.DATABASE_URL) {
    const sb = getSupabaseAdmin();
    if (!sb) throw new Error('Database not configured.');
    const { data, error } = await sb
      .from('media_assets')
      .insert({
        user_id: params.userId,
        project_id: params.projectId ?? null,
        asset_type: params.assetType,
        source: 'ai_generated',
        file_name: params.fileName,
        mime_type: params.mimeType,
        file_size_bytes: sizeBytes,
        duration_seconds: params.durationSeconds ?? null,
        r2_key: r2Key,
        public_url: publicUrl,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as { id: string; public_url: string; r2_key: string };
  }

  const res = await query<{ id: string; public_url: string; r2_key: string }>(
    `INSERT INTO media_assets (
      user_id, project_id, asset_type, source, file_name, mime_type,
      file_size_bytes, duration_seconds, r2_key, public_url
    ) VALUES ($1,$2,$3,'ai_generated',$4,$5,$6,$7,$8,$9)
    RETURNING *`,
    [
      params.userId,
      params.projectId ?? null,
      params.assetType,
      params.fileName,
      params.mimeType,
      sizeBytes,
      params.durationSeconds ?? null,
      r2Key,
      publicUrl,
    ]
  );

  return res.rows[0];
}

async function renderFreeMultiSceneStoryboard(params: {
  generationJobId: string;
  userId: string;
  projectId?: string | null;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  style?: VideoStyle;
  scenes: Array<{
    sceneId?: string;
    sceneNumber: number;
    title: string;
    visualPrompt: string;
    voiceoverText: string;
    durationSeconds: number;
    cameraMovement?: string;
    sourceImageUrl?: string;
  }>;
  providerVoiceId?: string;
  presenterVideoUrl?: string;
  usePresenterAudio?: boolean;
  includeCaptions?: boolean;
}): Promise<{
  finalAsset: { id: string; public_url: string; r2_key: string };
  totalDurationSeconds: number;
  brollSources: string[];
}> {
  const localIntermediateOnly = R2StorageService.isSupabaseStorageEnabled() && params.scenes.length > 6;
  const effectiveResolution: VideoResolution =
    process.env.VERCEL && params.scenes.length > 10 && params.resolution !== '720p'
      ? '720p'
      : params.resolution;
  const sceneEncoderPreset = params.scenes.length > 8 ? 'ultrafast' : 'veryfast';

  const usedBrollUrls = new Set<string>();
  const brollSources: string[] = [];
  const assembledInputs: Array<{
    sceneNumber: number;
    videoUrl: string;
    audioUrl?: string;
    keepClipAudio?: boolean;
    preNormalized?: boolean;
    voiceoverText?: string;
    durationSeconds: number;
  }> = [];

  let presenterCursorSeconds = 0;

  for (let idx = 0; idx < params.scenes.length; idx++) {
    const scene = params.scenes[idx];
    const pctBase = Math.round(20 + (idx / params.scenes.length) * 60);
    await updateGenerationJobStatus({
      jobId: params.generationJobId,
      status: 'generating_assets',
      progress: pctBase,
    });
    if (scene.sceneId) {
      await updateSceneFields(scene.sceneId, { status: 'generating' });
    }

    // Extract step badge if title starts with "01 ", "02 ", etc., and make pre-CTA reveal beat a bold impact card
    const stepMatch = scene.title.match(/^(\d{2})\s+(.+)$/);
    const cleanHeadline = stepMatch ? stepMatch[2] : scene.title;
    const stepLabel = stepMatch ? stepMatch[1] : undefined;
    const isImpactCard = !params.presenterVideoUrl && params.scenes.length >= 5 && idx === params.scenes.length - 2;
    const presenterMode = !params.presenterVideoUrl
      ? 'none'
      : idx === 0 || idx === params.scenes.length - 1
      ? 'fullscreen'
      : 'pip';

    const useNativePresenterAudio = Boolean(params.presenterVideoUrl && params.usePresenterAudio);
    const needVoice = !useNativePresenterAudio && Boolean(scene.voiceoverText.trim());
    const needBroll = !scene.sourceImageUrl && !isImpactCard && presenterMode !== 'fullscreen';

    // Fetch TTS voiceover and Pixabay B-roll in parallel per scene
    const [voiceBuffer, preFetchedBroll] = await Promise.all([
      (async (): Promise<Buffer | undefined> => {
        if (!needVoice) return undefined;
        try {
          if (process.env.ELEVENLABS_API_KEY) {
            const voiceOut = await providerRegistry.elevenlabs.synthesizeSpeech({
              providerVoiceId: String(params.providerVoiceId || '21m00Tcm4TlvDq8ikWAM'),
              text: scene.voiceoverText,
            });
            return voiceOut.audioBuffer;
          }
          const freeOut = await synthesizeFreeNeuralVoice({
            text: scene.voiceoverText,
            voiceId: params.providerVoiceId ? String(params.providerVoiceId) : 'en-NG-EzinneNeural',
            speakingSpeed: 1.08,
          });
          return freeOut.audioBuffer;
        } catch (ttsErr) {
          console.warn('[free-voice] Voice synthesis error:', ttsErr instanceof Error ? ttsErr.message : ttsErr);
          return undefined;
        }
      })(),
      needBroll
        ? fetchFreeBrollAsset({
            query: scene.visualPrompt,
            aspectRatio: params.aspectRatio,
            usedUrls: usedBrollUrls,
            allowPollinationsFallback: idx === 0,
          }).catch(() => null)
        : Promise.resolve(undefined),
    ]);

    const audioDuration = voiceBuffer ? await probeAudioBufferDuration(voiceBuffer) : 0;
    const syncedDuration = Math.min(
      45,
      Math.max(4, Math.round(scene.durationSeconds), audioDuration > 0 ? Math.ceil(audioDuration + 0.35) : 4)
    );

    let audioUrl: string | undefined;
    let audioAssetId: string | null = null;
    if (voiceBuffer && !localIntermediateOnly && useNativePresenterAudio) {
      const audioAsset = await persistMediaAsset({
        userId: params.userId,
        projectId: params.projectId,
        assetType: 'audio',
        fileName: `scene-${scene.sceneNumber}-vo-${Date.now()}.mp3`,
        mimeType: 'audio/mpeg',
        buffer: voiceBuffer,
        durationSeconds: audioDuration > 0 ? Math.ceil(audioDuration) : undefined,
      });
      audioUrl = audioAsset.public_url;
      audioAssetId = audioAsset.id;
    }

    const rendered = await renderFreeMarketingVideo({
      prompt: scene.visualPrompt,
      headline: cleanHeadline,
      stepLabel,
      isImpactCard,
      style: params.style,
      aspectRatio: params.aspectRatio,
      resolution: effectiveResolution,
      durationSeconds: syncedDuration,
      sourceImageUrl: scene.sourceImageUrl,
      presenterVideoUrl: params.presenterVideoUrl,
      presenterMode,
      presenterStartSeconds: presenterCursorSeconds,
      audioBuffer: voiceBuffer,
      minAudioDurationSeconds: audioDuration,
      cameraMovement: scene.cameraMovement,
      usedBrollUrls,
      preFetchedStockMedia: preFetchedBroll,
      allowPollinationsFallback: idx === 0,
      suppressFooter: true,
      preset: sceneEncoderPreset,
    });

    presenterCursorSeconds += rendered.durationSeconds;
    brollSources.push(rendered.brollSource);

    let sceneVideoUrl: string;
    if (localIntermediateOnly) {
      const tempKey = R2StorageService.buildObjectKey(params.userId, 'tmp-video', `scene-${scene.sceneNumber}-${Date.now()}.mp4`);
      const localPath = R2StorageService.getLocalFilePath(tempKey);
      const fsMod = await import('node:fs/promises');
      const pathMod = await import('node:path');
      await fsMod.mkdir(pathMod.dirname(localPath), { recursive: true });
      await fsMod.writeFile(localPath, rendered.videoBuffer);
      sceneVideoUrl = `/api/v1/media/files/${tempKey.split('/').map(encodeURIComponent).join('/')}`;
      if (scene.sceneId) {
        await updateSceneFields(scene.sceneId, { status: 'completed' });
      }
    } else {
      const videoAsset = await persistMediaAsset({
        userId: params.userId,
        projectId: params.projectId,
        assetType: 'video',
        fileName: `scene-${scene.sceneNumber}-${Date.now()}.mp4`,
        mimeType: 'video/mp4',
        buffer: rendered.videoBuffer,
        durationSeconds: rendered.durationSeconds,
      });
      sceneVideoUrl = videoAsset.public_url;

      if (scene.sceneId) {
        await updateSceneFields(scene.sceneId, {
          video_asset_id: videoAsset.id,
          ...(audioAssetId ? { audio_asset_id: audioAssetId } : {}),
          status: 'completed',
        });
      }
    }

    assembledInputs.push({
      sceneNumber: scene.sceneNumber,
      videoUrl: sceneVideoUrl,
      audioUrl,
      keepClipAudio: useNativePresenterAudio,
      preNormalized: !useNativePresenterAudio,
      voiceoverText: useNativePresenterAudio ? undefined : scene.voiceoverText,
      durationSeconds: rendered.durationSeconds,
    });
  }

  await updateGenerationJobStatus({
    jobId: params.generationJobId,
    status: 'rendering',
    progress: 85,
  });
  if (params.projectId) {
    await updateProjectFields(params.projectId, { status: 'rendering' });
  }

  const ambientBed = synthesizeAmbientCommercialBedWav(16);
  const assembled = await assembleProjectVideoWithFfmpeg({
    projectId: params.projectId ?? params.generationJobId,
    aspectRatio: params.aspectRatio,
    resolution: effectiveResolution,
    scenes: assembledInputs,
    backgroundMusicBuffer: ambientBed,
    musicVolume: 0.14,
    voiceVolume: 1.5,
    includeCaptions: params.includeCaptions ?? true,
  });

  await updateGenerationJobStatus({
    jobId: params.generationJobId,
    status: 'rendering',
    progress: 94,
  });

  const finalAsset = await persistMediaAsset({
    userId: params.userId,
    projectId: params.projectId,
    assetType: 'video',
    fileName: `final-${params.projectId ?? params.generationJobId}-${Date.now()}.mp4`,
    mimeType: 'video/mp4',
    buffer: assembled.outputBuffer,
    durationSeconds: assembled.totalDurationSeconds,
  });

  return {
    finalAsset,
    totalDurationSeconds: assembled.totalDurationSeconds,
    brollSources: Array.from(new Set(brollSources)),
  };
}

export async function processGenerationJob(payload: GenerationQueuePayload): Promise<void> {
  const { generationJobId, userId, projectId, sceneId, jobType, modelSlug, input, reservedCredits } = payload;

  const currentStatus = await getJobStatus(generationJobId);
  if (currentStatus === 'cancelled') {
    return;
  }

  try {
    await updateGenerationJobStatus({
      jobId: generationJobId,
      status: 'generating_assets',
      progress: 15,
    });

    if (projectId) {
      await updateProjectFields(projectId, { status: 'generating_assets' });
    }

    let outputPayload: Record<string, unknown> = {};

    if (jobType === 'text_to_video' || jobType === 'image_to_video') {
      const resolvedSlug = modelSlug || 'hartitudeh-free-studio';
      const requestedDuration = Math.min(300, Math.max(5, Number(input.durationSeconds ?? 15)));
      const basePrompt = String(input.prompt ?? input.motionPrompt ?? '');

      let asset;
      let externalJobId = '';
      let providerSlug = '';

      if (resolvedSlug === 'hartitudeh-free-studio') {
        const aspectRatio = (input.aspectRatio as AspectRatio) ?? '16:9';
        const style = input.style as VideoStyle | undefined;
        const resolution = (input.resolution as VideoResolution) ?? '1080p';
        const heroImageUrl = input.imageUrl ? String(input.imageUrl) : undefined;

        await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_assets', progress: 15 });
        const intelligence = providerRegistry.getIntelligenceAdapter();
        const plan = await intelligence.planProduction({
          prompt: basePrompt,
          durationSeconds: requestedDuration,
          aspectRatio,
          style,
        });

        const { finalAsset, totalDurationSeconds, brollSources } = await renderFreeMultiSceneStoryboard({
          generationJobId,
          userId,
          projectId,
          aspectRatio,
          resolution,
          style,
          providerVoiceId: input.providerVoiceId ? String(input.providerVoiceId) : 'en-NG-EzinneNeural',
          presenterVideoUrl: input.presenterVideoUrl ? String(input.presenterVideoUrl) : undefined,
          usePresenterAudio: Boolean(input.usePresenterAudio),
          includeCaptions: input.includeCaptions !== false,
          scenes: plan.scenes.map((sc, idx) => ({
            sceneNumber: sc.sceneNumber ?? idx + 1,
            title: sc.title,
            visualPrompt: sc.visualPrompt,
            voiceoverText: sc.voiceoverText,
            durationSeconds: sc.durationSeconds,
            cameraMovement: sc.cameraMovement,
            sourceImageUrl: idx === 0 ? heroImageUrl : undefined,
          })),
        });

        providerSlug = 'hartitudeh_free_studio';
        externalJobId = `free-multi-${generationJobId}-${plan.scenes.length}sc-${totalDurationSeconds}s-${brollSources.join('+')}`;
        asset = finalAsset;
      } else if (requestedDuration <= 10) {
        const { adapter, providerModelId } = providerRegistry.getVideoAdapter(resolvedSlug);
        const result = await adapter.generateVideo(
          {
            modelId: providerModelId,
            prompt: basePrompt,
            negativePrompt: input.negativePrompt ? String(input.negativePrompt) : undefined,
            style: input.style as VideoStyle | undefined,
            aspectRatio: (input.aspectRatio as AspectRatio) ?? '16:9',
            durationSeconds: requestedDuration,
            resolution: (input.resolution as VideoResolution) ?? '1080p',
            sourceImageUrl: input.imageUrl ? String(input.imageUrl) : undefined,
            cameraMovement: input.cameraMovement ? String(input.cameraMovement) : undefined,
          },
          async (pct) => {
            await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_assets', progress: pct });
          }
        );

        externalJobId = result.externalJobId;
        providerSlug = result.providerSlug;
        asset = await persistMediaAsset({
          userId,
          projectId,
          assetType: 'video',
          fileName: `${jobType}-${Date.now()}.mp4`,
          mimeType: 'video/mp4',
          remoteUrl: result.videoUrl,
          durationSeconds: result.durationSeconds,
        });
      } else {
        const { adapter, providerModelId } = providerRegistry.getVideoAdapter(resolvedSlug);
        const segmentCount = Math.ceil(requestedDuration / 10);
        const segmentClips: Array<{ sceneNumber: number; videoUrl: string; durationSeconds: number }> = [];

        for (let idx = 0; idx < segmentCount; idx++) {
          const segDuration = idx === segmentCount - 1 ? requestedDuration - idx * 10 || 10 : 10;
          const pctBase = Math.round(15 + (idx / segmentCount) * 65);
          await updateGenerationJobStatus({
            jobId: generationJobId,
            status: 'generating_assets',
            progress: pctBase,
          });

          const segResult = await adapter.generateVideo({
            modelId: providerModelId,
            prompt: `${basePrompt} (continuous sequence part ${idx + 1} of ${segmentCount})`,
            negativePrompt: input.negativePrompt ? String(input.negativePrompt) : undefined,
            style: input.style as VideoStyle | undefined,
            aspectRatio: (input.aspectRatio as AspectRatio) ?? '16:9',
            durationSeconds: Math.min(10, Math.max(5, segDuration)),
            resolution: (input.resolution as VideoResolution) ?? '1080p',
            sourceImageUrl: input.imageUrl ? String(input.imageUrl) : undefined,
            cameraMovement: input.cameraMovement ? String(input.cameraMovement) : undefined,
          });

          externalJobId = segResult.externalJobId;
          providerSlug = segResult.providerSlug;
          segmentClips.push({
            sceneNumber: idx + 1,
            videoUrl: segResult.videoUrl,
            durationSeconds: segDuration,
          });
        }

        await updateGenerationJobStatus({ jobId: generationJobId, status: 'rendering', progress: 85 });
        const assembled = await assembleProjectVideoWithFfmpeg({
          projectId: projectId ?? generationJobId,
          aspectRatio: (input.aspectRatio as AspectRatio) ?? '16:9',
          resolution: (input.resolution as VideoResolution) ?? '1080p',
          scenes: segmentClips,
          includeCaptions: false,
        });

        asset = await persistMediaAsset({
          userId,
          projectId,
          assetType: 'video',
          fileName: `${jobType}-${requestedDuration}s-${Date.now()}.mp4`,
          mimeType: 'video/mp4',
          buffer: assembled.outputBuffer,
          durationSeconds: assembled.totalDurationSeconds,
        });
      }

      if (sceneId) {
        await updateSceneFields(sceneId, { video_asset_id: asset.id, status: 'completed' });
      }
      if (projectId && !sceneId) {
        await updateProjectFields(projectId, { final_video_url: asset.public_url });
      }

      outputPayload = {
        assetId: asset.id,
        videoUrl: asset.public_url,
        externalJobId,
        providerSlug,
      };
    } else if (jobType === 'voice_generation') {
      await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_audio', progress: 35 });
      const text = String(input.text || '');
      const requestedVoice = String(input.providerVoiceId || 'en-NG-EzinneNeural');
      const useElevenLabs = Boolean(process.env.ELEVENLABS_API_KEY) && input.providerSlug === 'elevenlabs';

      let audioBuffer: Buffer;
      let mimeType = 'audio/mpeg';
      if (useElevenLabs) {
        const voice = await providerRegistry.elevenlabs.synthesizeSpeech({
          providerVoiceId: requestedVoice,
          text,
          speakingSpeed: Number(input.speakingSpeed ?? 1.0),
          style: input.style ? String(input.style) : undefined,
        });
        audioBuffer = voice.audioBuffer;
        mimeType = voice.mimeType;
      } else {
        const freeVoice = await synthesizeFreeNeuralVoice({
          text,
          voiceId: requestedVoice,
          speakingSpeed: Number(input.speakingSpeed ?? 1.0),
        });
        audioBuffer = freeVoice.audioBuffer;
        mimeType = freeVoice.mimeType;
      }

      const asset = await persistMediaAsset({
        userId,
        projectId,
        assetType: 'audio',
        fileName: `voice-${Date.now()}.mp3`,
        mimeType,
        buffer: audioBuffer,
      });

      outputPayload = {
        assetId: asset.id,
        audioUrl: asset.public_url,
        characterCount: text.length,
      };
    } else if (jobType === 'image_generation') {
      const { adapter, providerModelId } = providerRegistry.getImageAdapter(modelSlug || 'free-flux');
      const img = await adapter.generateImage({
        modelId: providerModelId,
        prompt: String(input.prompt || ''),
        aspectRatio: (input.aspectRatio as AspectRatio) ?? '1:1',
        sourceImageUrl: input.sourceImageUrl ? String(input.sourceImageUrl) : undefined,
      });

      const asset = await persistMediaAsset({
        userId,
        projectId,
        assetType: 'image',
        fileName: `image-${Date.now()}.png`,
        mimeType: 'image/png',
        remoteUrl: img.imageUrl,
      });

      outputPayload = { assetId: asset.id, imageUrl: asset.public_url };
    } else if (jobType === 'talking_photo') {
      const result = await providerRegistry.did.generateTalkingPhoto(
        {
          photoUrl: String(input.photoUrl),
          scriptText: input.scriptText ? String(input.scriptText) : undefined,
          audioUrl: input.audioUrl ? String(input.audioUrl) : undefined,
          voiceId: input.voiceId ? String(input.voiceId) : undefined,
          language: input.language ? String(input.language) : 'en',
        },
        async (pct) => {
          await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_assets', progress: pct });
        }
      );

      const asset = await persistMediaAsset({
        userId,
        projectId,
        assetType: 'video',
        fileName: `talking-photo-${Date.now()}.mp4`,
        mimeType: 'video/mp4',
        remoteUrl: result.videoUrl,
        durationSeconds: result.durationSeconds,
      });

      if (projectId) await updateProjectFields(projectId, { final_video_url: asset.public_url });
      outputPayload = { assetId: asset.id, videoUrl: asset.public_url };
    } else if (jobType === 'avatar_video') {
      const result = await providerRegistry.heygen.generateAvatarVideo(
        {
          avatarId: String(input.avatarId),
          scriptText: String(input.scriptText),
          voiceId: String(input.voiceId),
          aspectRatio: (input.aspectRatio as AspectRatio) ?? '16:9',
          backgroundColor: input.backgroundColor ? String(input.backgroundColor) : '#0F172A',
          backgroundImageUrl: input.backgroundImageUrl ? String(input.backgroundImageUrl) : undefined,
        },
        async (pct) => {
          await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_assets', progress: pct });
        }
      );

      const asset = await persistMediaAsset({
        userId,
        projectId,
        assetType: 'video',
        fileName: `avatar-${Date.now()}.mp4`,
        mimeType: 'video/mp4',
        remoteUrl: result.videoUrl,
        durationSeconds: result.durationSeconds,
      });

      if (projectId) await updateProjectFields(projectId, { final_video_url: asset.public_url });
      outputPayload = { assetId: asset.id, videoUrl: asset.public_url };
    } else if (
      jobType === 'director_orchestration' ||
      jobType === 'script_to_video' ||
      jobType === 'product_ad'
    ) {
      if (!projectId) throw new Error('projectId is required for multi-scene orchestration.');

      let project: { aspect_ratio: AspectRatio; style: VideoStyle; title: string };
      let scenes: Array<{
        id: string;
        scene_number: number;
        title: string;
        visual_prompt: string;
        negative_prompt: string | null;
        voiceover_text: string;
        duration_seconds: number;
        camera_movement: string;
      }>;

      if (!process.env.DATABASE_URL) {
        const sb = getSupabaseAdmin()!;
        const { data: p } = await sb.from('projects').select('aspect_ratio, style, title').eq('id', projectId).single();
        const { data: sc } = await sb.from('scenes').select('*').eq('project_id', projectId).order('scene_number', { ascending: true });
        project = p as { aspect_ratio: AspectRatio; style: VideoStyle; title: string };
        scenes = (sc ?? []) as typeof scenes;
      } else {
        const projectRes = await query<{ aspect_ratio: AspectRatio; style: VideoStyle; title: string }>(
          'SELECT aspect_ratio, style, title FROM projects WHERE id = $1',
          [projectId]
        );
        const scenesRes = await query<(typeof scenes)[number]>(
          'SELECT * FROM scenes WHERE project_id = $1 ORDER BY scene_number ASC',
          [projectId]
        );
        project = projectRes.rows[0];
        scenes = scenesRes.rows;
      }

      if (scenes.length === 0) throw new Error('No scenes found in storyboard.');

      const resolvedModel = modelSlug || 'hartitudeh-free-studio';
      const useFreeEngine = resolvedModel === 'hartitudeh-free-studio' || !process.env.FAL_API_KEY;

      let finalAsset: { id: string; public_url: string; r2_key: string };
      let totalDurationSeconds: number;

      if (useFreeEngine) {
        const result = await renderFreeMultiSceneStoryboard({
          generationJobId,
          userId,
          projectId,
          aspectRatio: project.aspect_ratio,
          resolution: (input.resolution as VideoResolution) ?? '1080p',
          style: project.style,
          providerVoiceId: input.providerVoiceId ? String(input.providerVoiceId) : 'en-NG-EzinneNeural',
          presenterVideoUrl: input.presenterVideoUrl ? String(input.presenterVideoUrl) : undefined,
          usePresenterAudio: Boolean(input.usePresenterAudio),
          includeCaptions: Boolean(input.includeCaptions ?? true),
          scenes: scenes.map((sc, idx) => ({
            sceneId: sc.id,
            sceneNumber: sc.scene_number,
            title: sc.title || `SCENE ${sc.scene_number}`,
            visualPrompt: sc.visual_prompt,
            voiceoverText: sc.voiceover_text,
            durationSeconds: Number(sc.duration_seconds),
            cameraMovement: sc.camera_movement,
            sourceImageUrl: idx === 0 && input.productImageUrl ? String(input.productImageUrl) : undefined,
          })),
        });
        finalAsset = result.finalAsset;
        totalDurationSeconds = result.totalDurationSeconds;
      } else {
        const assembledInputs: Array<{
          sceneNumber: number;
          videoUrl: string;
          audioUrl?: string;
          voiceoverText?: string;
          durationSeconds: number;
        }> = [];

        for (let idx = 0; idx < scenes.length; idx++) {
          const scene = scenes[idx];
          const pctBase = Math.round(15 + (idx / scenes.length) * 55);
          await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_assets', progress: pctBase });
          await updateSceneFields(scene.id, { status: 'generating' });

          const { adapter, providerModelId } = providerRegistry.getVideoAdapter(resolvedModel);
          const videoResult = await adapter.generateVideo({
            modelId: providerModelId,
            prompt: scene.visual_prompt,
            negativePrompt: scene.negative_prompt ?? undefined,
            style: project.style,
            aspectRatio: project.aspect_ratio,
            durationSeconds: Math.min(10, Math.max(5, Math.round(Number(scene.duration_seconds)))),
            cameraMovement: scene.camera_movement,
          });
          const videoAsset = await persistMediaAsset({
            userId,
            projectId,
            assetType: 'video',
            fileName: `scene-${scene.scene_number}-${Date.now()}.mp4`,
            mimeType: 'video/mp4',
            remoteUrl: videoResult.videoUrl,
            durationSeconds: videoResult.durationSeconds,
          });

          let audioUrl: string | undefined;
          let audioAssetId: string | null = null;
          if (scene.voiceover_text.trim()) {
            await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_audio', progress: pctBase + 5 });
            let voiceBuffer: Buffer;
            if (process.env.ELEVENLABS_API_KEY) {
              const voiceOut = await providerRegistry.elevenlabs.synthesizeSpeech({
                providerVoiceId: String(input.providerVoiceId || '21m00Tcm4TlvDq8ikWAM'),
                text: scene.voiceover_text,
              });
              voiceBuffer = voiceOut.audioBuffer;
            } else {
              const freeOut = await synthesizeFreeNeuralVoice({
                text: scene.voiceover_text,
                voiceId: input.providerVoiceId ? String(input.providerVoiceId) : 'en-NG-EzinneNeural',
              });
              voiceBuffer = freeOut.audioBuffer;
            }
            const audioAsset = await persistMediaAsset({
              userId,
              projectId,
              assetType: 'audio',
              fileName: `scene-${scene.scene_number}-vo-${Date.now()}.mp3`,
              mimeType: 'audio/mpeg',
              buffer: voiceBuffer,
            });
            audioUrl = audioAsset.public_url;
            audioAssetId = audioAsset.id;
          }

          await updateSceneFields(scene.id, {
            video_asset_id: videoAsset.id,
            ...(audioAssetId ? { audio_asset_id: audioAssetId } : {}),
            status: 'completed',
          });

          assembledInputs.push({
            sceneNumber: scene.scene_number,
            videoUrl: videoAsset.public_url,
            audioUrl,
            voiceoverText: scene.voiceover_text,
            durationSeconds: Number(scene.duration_seconds),
          });
        }

        await updateGenerationJobStatus({ jobId: generationJobId, status: 'rendering', progress: 82 });
        await updateProjectFields(projectId, { status: 'rendering' });

        const assembled = await assembleProjectVideoWithFfmpeg({
          projectId,
          aspectRatio: project.aspect_ratio,
          resolution: (input.resolution as VideoResolution) ?? '1080p',
          scenes: assembledInputs,
          includeCaptions: Boolean(input.includeCaptions ?? true),
        });

        finalAsset = await persistMediaAsset({
          userId,
          projectId,
          assetType: 'video',
          fileName: `final-${projectId}-${Date.now()}.mp4`,
          mimeType: 'video/mp4',
          buffer: assembled.outputBuffer,
          durationSeconds: assembled.totalDurationSeconds,
        });
        totalDurationSeconds = assembled.totalDurationSeconds;
      }

      await updateProjectFields(projectId, { final_video_url: finalAsset.public_url });
      outputPayload = {
        assetId: finalAsset.id,
        videoUrl: finalAsset.public_url,
        durationSeconds: totalDurationSeconds,
      };
    } else if (jobType === 'render_export') {
      if (!projectId) throw new Error('projectId is required for render_export');
      await updateGenerationJobStatus({ jobId: generationJobId, status: 'rendering', progress: 40 });
      await updateProjectFields(projectId, { status: 'rendering' });

      const projectRes = await query<{ aspect_ratio: AspectRatio }>('SELECT aspect_ratio FROM projects WHERE id = $1', [
        projectId,
      ]);
      const scenesRes = await query<{
        scene_number: number;
        voiceover_text: string;
        duration_seconds: number;
        video_url: string | null;
        audio_url: string | null;
      }>(
        `SELECT s.scene_number, s.voiceover_text, s.duration_seconds,
                va.public_url AS video_url, aa.public_url AS audio_url
         FROM scenes s
         LEFT JOIN media_assets va ON va.id = s.video_asset_id
         LEFT JOIN media_assets aa ON aa.id = s.audio_asset_id
         WHERE s.project_id = $1
         ORDER BY s.scene_number ASC`,
        [projectId]
      );

      const validScenes = scenesRes.rows
        .filter((s) => Boolean(s.video_url))
        .map((s) => ({
          sceneNumber: s.scene_number,
          videoUrl: String(s.video_url),
          audioUrl: s.audio_url ?? undefined,
          voiceoverText: s.voiceover_text,
          durationSeconds: Number(s.duration_seconds),
        }));

      const assembled = await assembleProjectVideoWithFfmpeg({
        projectId,
        aspectRatio: projectRes.rows[0]?.aspect_ratio ?? '16:9',
        resolution: (input.resolution as VideoResolution) ?? '1080p',
        scenes: validScenes,
        backgroundMusicUrl: input.backgroundMusicUrl ? String(input.backgroundMusicUrl) : undefined,
        musicVolume: Number(input.musicVolume ?? 0.25),
        voiceVolume: Number(input.voiceVolume ?? 1.0),
        includeCaptions: Boolean(input.includeCaptions ?? true),
      });

      const finalAsset = await persistMediaAsset({
        userId,
        projectId,
        assetType: 'video',
        fileName: `export-${projectId}-${Date.now()}.mp4`,
        mimeType: 'video/mp4',
        buffer: assembled.outputBuffer,
        durationSeconds: assembled.totalDurationSeconds,
      });

      await updateProjectFields(projectId, { final_video_url: finalAsset.public_url });
      outputPayload = { assetId: finalAsset.id, videoUrl: finalAsset.public_url };
    }

    await CreditLedgerService.settleReservedCredits({
      userId,
      reservedCredits,
      actualCredits: reservedCredits,
      idempotencyKey: `settle:${generationJobId}`,
      referenceType: 'generation_job',
      referenceId: generationJobId,
      description: `Completed ${jobType} generation`,
    });

    await updateGenerationJobStatus({
      jobId: generationJobId,
      status: 'completed',
      progress: 100,
      outputPayload,
      actualCredits: reservedCredits,
    });

    if (projectId) {
      await updateProjectFields(projectId, { status: 'completed' });
    }

    await createNotification({
      userId,
      type: 'success',
      title: 'Generation Complete',
      message: `Your ${jobType.replace(/_/g, ' ')} job has finished and is ready to preview or download.`,
      actionUrl: projectId ? `/dashboard/projects/${projectId}` : '/dashboard/media',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown worker error';
    const isRetryable = err instanceof ProviderRequestError ? err.retryable : false;
    const errorCode =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : 'GENERATION_FAILED';

    await CreditLedgerService.refundReservedCredits({
      userId,
      reservedCredits,
      idempotencyKey: `refund:${generationJobId}`,
      referenceType: 'generation_job',
      referenceId: generationJobId,
      reason: `Automatic refund for failed ${jobType}: ${message}`,
    });

    await updateGenerationJobStatus({
      jobId: generationJobId,
      status: 'failed',
      errorCode,
      errorMessage: message,
    });

    if (projectId) {
      await updateProjectFields(projectId, { status: 'failed' });
    }

    await createNotification({
      userId,
      type: 'error',
      title: 'Generation Failed (Credits Refunded)',
      message: `${message} Your ${reservedCredits} reserved credits have been refunded.`,
      actionUrl: projectId ? `/dashboard/projects/${projectId}` : '/dashboard/credits',
    });

    if (isRetryable) {
      throw err;
    }
  }
}
