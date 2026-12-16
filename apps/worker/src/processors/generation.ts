import { providerRegistry } from '@hartitudeh/ai-adapters';
import {
  CreditLedgerService,
  createNotification,
  query,
  updateGenerationJobStatus,
} from '@hartitudeh/db';
import { R2StorageService, assembleProjectVideoWithFfmpeg } from '@hartitudeh/media';
import { ProviderRequestError, type AspectRatio, type VideoResolution, type VideoStyle } from '@hartitudeh/shared';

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

async function persistMediaAsset(params: {
  userId: string;
  projectId?: string | null;
  assetType: 'video' | 'image' | 'audio';
  fileName: string;
  mimeType: string;
  remoteUrl?: string;
  buffer?: Buffer;
  durationSeconds?: number;
}) {
  let r2Key = `external/${params.userId}/${Date.now()}-${params.fileName}`;
  let publicUrl = params.remoteUrl ?? '';
  let sizeBytes = params.buffer?.byteLength ?? 0;

  if (R2StorageService.isConfigured()) {
    const key = R2StorageService.buildObjectKey(params.userId, params.assetType, params.fileName);
    if (params.buffer) {
      const uploaded = await R2StorageService.uploadBuffer({
        key,
        body: params.buffer,
        contentType: params.mimeType,
      });
      r2Key = uploaded.key;
      publicUrl = uploaded.url;
    } else if (params.remoteUrl) {
      const ingested = await R2StorageService.ingestRemoteUrl({
        remoteUrl: params.remoteUrl,
        key,
        fallbackContentType: params.mimeType,
      });
      r2Key = ingested.key;
      publicUrl = ingested.url;
      sizeBytes = ingested.sizeBytes;
    }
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

export async function processGenerationJob(payload: GenerationQueuePayload): Promise<void> {
  const { generationJobId, userId, projectId, sceneId, jobType, modelSlug, input, reservedCredits } = payload;

  // Check if job was cancelled before execution
  const jobCheck = await query<{ status: string }>('SELECT status FROM generation_jobs WHERE id = $1', [generationJobId]);
  if (jobCheck.rows[0]?.status === 'cancelled') {
    return;
  }

  try {
    await updateGenerationJobStatus({
      jobId: generationJobId,
      status: 'generating_assets',
      progress: 15,
    });

    if (projectId) {
      await query('UPDATE projects SET status = $2 WHERE id = $1', [projectId, 'generating_assets']);
    }

    let outputPayload: Record<string, unknown> = {};

    if (jobType === 'text_to_video' || jobType === 'image_to_video') {
      const resolvedSlug = modelSlug || (jobType === 'image_to_video' ? 'fal-kling-v2-i2v' : 'fal-kling-v2-t2v');
      const { adapter, providerModelId } = providerRegistry.getVideoAdapter(resolvedSlug);
      const requestedDuration = Math.min(300, Math.max(5, Number(input.durationSeconds ?? 10)));
      const basePrompt = String(input.prompt ?? input.motionPrompt ?? '');

      let asset;
      let externalJobId = '';
      let providerSlug = '';

      if (requestedDuration <= 10) {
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
        // Long-form (>10s up to 5 minutes): split into 10s provider clips and stitch via FFmpeg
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
        await query('UPDATE scenes SET video_asset_id = $2, status = $3 WHERE id = $1', [
          sceneId,
          asset.id,
          'completed',
        ]);
      }

      if (projectId && !sceneId) {
        await query('UPDATE projects SET final_video_url = $2 WHERE id = $1', [projectId, asset.public_url]);
      }

      outputPayload = {
        assetId: asset.id,
        videoUrl: asset.public_url,
        externalJobId,
        providerSlug,
      };
    } else if (jobType === 'voice_generation') {
      await updateGenerationJobStatus({ jobId: generationJobId, status: 'generating_audio', progress: 35 });

      const voice = await providerRegistry.elevenlabs.synthesizeSpeech({
        providerVoiceId: String(input.providerVoiceId || '21m00Tcm4TlvDq8ikWAM'),
        text: String(input.text || ''),
        speakingSpeed: Number(input.speakingSpeed ?? 1.0),
        style: input.style ? String(input.style) : undefined,
      });

      const asset = await persistMediaAsset({
        userId,
        projectId,
        assetType: 'audio',
        fileName: `voice-${Date.now()}.mp3`,
        mimeType: voice.mimeType,
        buffer: voice.audioBuffer,
      });

      outputPayload = {
        assetId: asset.id,
        audioUrl: asset.public_url,
        characterCount: voice.characterCount,
      };
    } else if (jobType === 'image_generation') {
      const { adapter, providerModelId } = providerRegistry.getImageAdapter(modelSlug || 'fal-flux-pro');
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

      outputPayload = {
        assetId: asset.id,
        imageUrl: asset.public_url,
      };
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

      if (projectId) {
        await query('UPDATE projects SET final_video_url = $2 WHERE id = $1', [projectId, asset.public_url]);
      }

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

      if (projectId) {
        await query('UPDATE projects SET final_video_url = $2 WHERE id = $1', [projectId, asset.public_url]);
      }

      outputPayload = { assetId: asset.id, videoUrl: asset.public_url };
    } else if (
      jobType === 'director_orchestration' ||
      jobType === 'script_to_video' ||
      jobType === 'product_ad'
    ) {
      if (!projectId) throw new Error('projectId is required for multi-scene orchestration.');

      const projectRes = await query<{
        aspect_ratio: AspectRatio;
        style: VideoStyle;
        title: string;
      }>('SELECT aspect_ratio, style, title FROM projects WHERE id = $1', [projectId]);
      const project = projectRes.rows[0];
      const scenesRes = await query<{
        id: string;
        scene_number: number;
        visual_prompt: string;
        negative_prompt: string | null;
        voiceover_text: string;
        duration_seconds: number;
        camera_movement: string;
        transition_type: string;
      }>('SELECT * FROM scenes WHERE project_id = $1 ORDER BY scene_number ASC', [projectId]);

      const scenes = scenesRes.rows;
      if (scenes.length === 0) throw new Error('No scenes found in storyboard.');

      const resolvedModel = modelSlug || 'fal-kling-v2-t2v';
      const { adapter, providerModelId } = providerRegistry.getVideoAdapter(resolvedModel);

      const assembledInputs: Array<{
        sceneNumber: number;
        videoUrl: string;
        audioUrl?: string;
        voiceoverText?: string;
        durationSeconds: number;
      }> = [];

      // Step A: Generate each scene video + voiceover
      for (let idx = 0; idx < scenes.length; idx++) {
        const scene = scenes[idx];
        const pctBase = Math.round(15 + (idx / scenes.length) * 55);
        await updateGenerationJobStatus({
          jobId: generationJobId,
          status: 'generating_assets',
          progress: pctBase,
        });

        await query('UPDATE scenes SET status = $2 WHERE id = $1', [scene.id, 'generating']);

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
        if (scene.voiceover_text.trim() && process.env.ELEVENLABS_API_KEY) {
          await updateGenerationJobStatus({
            jobId: generationJobId,
            status: 'generating_audio',
            progress: pctBase + 5,
          });
          const voiceOut = await providerRegistry.elevenlabs.synthesizeSpeech({
            providerVoiceId: String(input.providerVoiceId || '21m00Tcm4TlvDq8ikWAM'),
            text: scene.voiceover_text,
          });
          const audioAsset = await persistMediaAsset({
            userId,
            projectId,
            assetType: 'audio',
            fileName: `scene-${scene.scene_number}-vo-${Date.now()}.mp3`,
            mimeType: 'audio/mpeg',
            buffer: voiceOut.audioBuffer,
          });
          audioUrl = audioAsset.public_url;
          audioAssetId = audioAsset.id;
        }

        await query(
          `UPDATE scenes
           SET video_asset_id = $2,
               audio_asset_id = COALESCE($3, audio_asset_id),
               status = 'completed'
           WHERE id = $1`,
          [scene.id, videoAsset.id, audioAssetId]
        );

        assembledInputs.push({
          sceneNumber: scene.scene_number,
          videoUrl: videoAsset.public_url,
          audioUrl,
          voiceoverText: scene.voiceover_text,
          durationSeconds: Number(scene.duration_seconds),
        });
      }

      // Step B: Assemble complete MP4 via FFmpeg
      await updateGenerationJobStatus({ jobId: generationJobId, status: 'rendering', progress: 82 });
      await query('UPDATE projects SET status = $2 WHERE id = $1', [projectId, 'rendering']);

      const assembled = await assembleProjectVideoWithFfmpeg({
        projectId,
        aspectRatio: project.aspect_ratio,
        resolution: (input.resolution as VideoResolution) ?? '1080p',
        scenes: assembledInputs,
        includeCaptions: Boolean(input.includeCaptions ?? true),
      });

      const finalAsset = await persistMediaAsset({
        userId,
        projectId,
        assetType: 'video',
        fileName: `final-${projectId}-${Date.now()}.mp4`,
        mimeType: 'video/mp4',
        buffer: assembled.outputBuffer,
        durationSeconds: assembled.totalDurationSeconds,
      });

      await query(
        `INSERT INTO exports (
          user_id, project_id, generation_job_id, media_asset_id,
          format, resolution, aspect_ratio, has_captions, status,
          download_url, duration_seconds, file_size_bytes
        ) VALUES ($1,$2,$3,$4,'mp4',$5,$6,$7,'completed',$8,$9,$10)`,
        [
          userId,
          projectId,
          generationJobId,
          finalAsset.id,
          (input.resolution as VideoResolution) ?? '1080p',
          project.aspect_ratio,
          Boolean(input.includeCaptions ?? true),
          finalAsset.public_url,
          assembled.totalDurationSeconds,
          assembled.outputBuffer.byteLength,
        ]
      );

      await query('UPDATE projects SET final_video_url = $2 WHERE id = $1', [
        projectId,
        finalAsset.public_url,
      ]);

      outputPayload = {
        assetId: finalAsset.id,
        videoUrl: finalAsset.public_url,
        durationSeconds: assembled.totalDurationSeconds,
      };
    } else if (jobType === 'render_export') {
      if (!projectId) throw new Error('projectId is required for render_export');
      await updateGenerationJobStatus({ jobId: generationJobId, status: 'rendering', progress: 40 });
      await query('UPDATE projects SET status = $2 WHERE id = $1', [projectId, 'rendering']);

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

      await query(
        `UPDATE exports
         SET status = 'completed',
             media_asset_id = $2,
             download_url = $3,
             duration_seconds = $4,
             file_size_bytes = $5
         WHERE generation_job_id = $1`,
        [
          generationJobId,
          finalAsset.id,
          finalAsset.public_url,
          assembled.totalDurationSeconds,
          assembled.outputBuffer.byteLength,
        ]
      );

      await query('UPDATE projects SET final_video_url = $2 WHERE id = $1', [
        projectId,
        finalAsset.public_url,
      ]);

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
      await query('UPDATE projects SET status = $2 WHERE id = $1', [projectId, 'completed']);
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

    // Refund credits immediately if this is non-retryable or final attempt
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
      await query('UPDATE projects SET status = $2 WHERE id = $1', [projectId, 'failed']);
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
