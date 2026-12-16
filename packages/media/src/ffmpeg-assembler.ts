import { spawn } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { findMonorepoRoot, R2StorageService } from './r2.ts';

let cachedFfmpegPath: string | null = null;

function ensureExecutableFfmpeg(binPath: string): string {
  if (process.platform === 'win32' || !path.isAbsolute(binPath)) {
    return binPath;
  }
  try {
    fsSync.accessSync(binPath, fsSync.constants.X_OK);
    return binPath;
  } catch {
    const tmpBin = path.join(os.tmpdir(), 'hartitudeh-ffmpeg');
    try {
      if (!fsSync.existsSync(tmpBin)) {
        fsSync.copyFileSync(binPath, tmpBin);
      }
      fsSync.chmodSync(tmpBin, 0o755);
      return tmpBin;
    } catch {
      return binPath;
    }
  }
}

export function resolveFfmpegPath(): string {
  if (process.env.FFMPEG_PATH && fsSync.existsSync(process.env.FFMPEG_PATH)) {
    return ensureExecutableFfmpeg(process.env.FFMPEG_PATH);
  }
  if (cachedFfmpegPath && fsSync.existsSync(cachedFfmpegPath)) {
    return cachedFfmpegPath;
  }

  const binName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const platformKey = `${process.platform}-${process.arch}`;

  // Static specifier lets Next.js / @vercel/nft trace @ffmpeg-installer/ffmpeg cleanly
  try {
    const req = createRequire(import.meta.url);
    const mod = req('@ffmpeg-installer/ffmpeg') as { path?: string };
    if (mod?.path && fsSync.existsSync(mod.path)) {
      cachedFfmpegPath = ensureExecutableFfmpeg(mod.path);
      return cachedFfmpegPath;
    }
  } catch {
    // Try filesystem candidate scan below
  }

  const startDirs = new Set<string>([
    process.cwd(),
    findMonorepoRoot(),
    path.dirname(fileURLToPath(import.meta.url)),
    '/var/task',
    '/var/task/apps/web',
  ]);

  const candidates: string[] = [];
  for (const start of startDirs) {
    let cur = path.resolve(start);
    for (let i = 0; i < 6; i++) {
      candidates.push(
        path.join(cur, 'node_modules', '@ffmpeg-installer', platformKey, binName),
        path.join(cur, 'node_modules', '@ffmpeg-installer', 'linux-x64', 'ffmpeg'),
        path.join(cur, 'node_modules', '@ffmpeg-installer', 'linux-arm64', 'ffmpeg'),
        path.join(cur, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe'),
        path.join(cur, 'node_modules', '@ffmpeg-installer', 'darwin-arm64', 'ffmpeg'),
        path.join(cur, 'node_modules', '@ffmpeg-installer', 'darwin-x64', 'ffmpeg')
      );
      const parent = path.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }

  for (const c of candidates) {
    if (fsSync.existsSync(c)) {
      // Avoid matching wrong-OS binaries when cross-checking fallback list
      if (c.endsWith('.exe') && process.platform !== 'win32') continue;
      if (!c.endsWith('.exe') && process.platform === 'win32') continue;
      cachedFfmpegPath = ensureExecutableFfmpeg(c);
      return cachedFfmpegPath;
    }
  }

  return process.env.FFMPEG_PATH || 'ffmpeg';
}

export interface SceneCompositionInput {
  sceneNumber: number;
  videoUrl: string;
  audioUrl?: string;
  keepClipAudio?: boolean;
  preNormalized?: boolean;
  voiceoverText?: string;
  durationSeconds: number;
  transitionType?: string;
}

export interface AssembleVideoOptions {
  projectId: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  resolution: '720p' | '1080p' | '4k';
  scenes: SceneCompositionInput[];
  backgroundMusicUrl?: string;
  backgroundMusicBuffer?: Buffer;
  musicVolume?: number;
  voiceVolume?: number;
  includeCaptions?: boolean;
  logoUrl?: string;
}

function getDimensions(aspectRatio: string, resolution: string): { width: number; height: number } {
  const scale = resolution === '4k' ? 2 : resolution === '720p' ? 0.6667 : 1;
  const base: Record<string, [number, number]> = {
    '16:9': [1920, 1080],
    '9:16': [1080, 1920],
    '1:1': [1080, 1080],
    '4:5': [1080, 1350],
  };
  const [bw, bh] = base[aspectRatio] ?? [1920, 1080];
  const roundEven = (n: number) => Math.round((n * scale) / 2) * 2;
  return { width: roundEven(bw), height: roundEven(bh) };
}

function formatSrtTimestamp(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

export function generateSrtSubtitles(scenes: SceneCompositionInput[]): string {
  let cursor = 0;
  const blocks: string[] = [];
  let idx = 1;

  for (const scene of scenes) {
    const start = cursor;
    const end = cursor + scene.durationSeconds;
    cursor = end;

    const text = scene.voiceoverText?.trim();
    if (!text) continue;

    // Short 3-4 word pop captions matching fast-cut ad style (avoid 1-word orphans)
    const words = text.split(/\s+/).filter(Boolean);
    const chunkSize = 4;
    if (words.length <= chunkSize) {
      blocks.push(`${idx}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${text}\n`);
      idx++;
      continue;
    }

    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += chunkSize) {
      chunks.push(words.slice(i, i + chunkSize).join(' '));
    }
    if (chunks.length >= 2 && chunks[chunks.length - 1].split(/\s+/).length === 1) {
      const orphan = chunks.pop()!;
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${orphan}`;
    }
    const perChunk = (end - start) / chunks.length;
    for (let c = 0; c < chunks.length; c++) {
      const cs = start + c * perChunk;
      const ce = c === chunks.length - 1 ? end : start + (c + 1) * perChunk;
      blocks.push(`${idx}\n${formatSrtTimestamp(cs)} --> ${formatSrtTimestamp(ce)}\n${chunks[c]}\n`);
      idx++;
    }
  }

  return blocks.join('\n');
}

async function downloadToFile(url: string, destPath: string): Promise<void> {
  const { R2StorageService } = await import('./r2.ts');
  if (url.startsWith('/api/v1/media/files/')) {
    const relKey = decodeURIComponent(url.replace('/api/v1/media/files/', ''));
    const localPath = R2StorageService.getLocalFilePath(relKey);
    await fs.copyFile(localPath, destPath);
    return;
  }
  const supaMarker = `/storage/v1/object/public/${process.env.SUPABASE_STORAGE_BUCKET || 'hartitudeh-media'}/`;
  const markerIdx = url.indexOf(supaMarker);
  if (markerIdx !== -1) {
    const relKey = decodeURIComponent(url.slice(markerIdx + supaMarker.length));
    const localPath = R2StorageService.getLocalFilePath(relKey);
    if (fsSync.existsSync(localPath)) {
      await fs.copyFile(localPath, destPath);
      return;
    }
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch media asset (${res.status}) from ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(destPath, buf);
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const bin = resolveFfmpegPath();
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', (err) => reject(new Error(`FFmpeg launch failed (${bin}): ${err.message}`)));
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-800)}`));
    });
  });
}

/**
 * Assembles scene clips, narration audio, optional background music, and SRT subtitles into a deliverable MP4.
 */
export async function assembleProjectVideoWithFfmpeg(options: AssembleVideoOptions): Promise<{
  outputBuffer: Buffer;
  srtContent: string;
  totalDurationSeconds: number;
}> {
  if (options.scenes.length === 0) {
    throw new Error('Cannot assemble video: project has no scenes.');
  }

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), `hartitudeh-${options.projectId}-`));
  try {
    const { width, height } = getDimensions(options.aspectRatio, options.resolution);
    const normalizedClips: string[] = [];

    for (const scene of options.scenes.sort((a, b) => a.sceneNumber - b.sceneNumber)) {
      const rawVideo = path.join(workDir, `raw-${scene.sceneNumber}.mp4`);
      await downloadToFile(scene.videoUrl, rawVideo);

      if (scene.preNormalized && !scene.audioUrl) {
        normalizedClips.push(rawVideo);
        continue;
      }

      const normVideo = path.join(workDir, `norm-${scene.sceneNumber}.mp4`);
      const fadeOutStart = Math.max(0.4, scene.durationSeconds - 0.22);
      const vf = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,fade=t=in:st=0:d=0.22,fade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.22,format=yuv420p`;

      if (scene.audioUrl) {
        const rawAudio = path.join(workDir, `audio-${scene.sceneNumber}.mp3`);
        await downloadToFile(scene.audioUrl, rawAudio);
        // Explicit -map 0:v:0 -map 1:a:0 prevents FFmpeg from picking rawVideo's silent anullsrc stream!
        await runFfmpeg([
          '-y',
          '-i', rawVideo,
          '-i', rawAudio,
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-vf', vf,
          '-af', 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad',
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-t', String(scene.durationSeconds),
          normVideo,
        ]);
      } else if (scene.keepClipAudio) {
        // Keep presenter clip's original voice track cleanly mapped and padded if shorter
        await runFfmpeg([
          '-y',
          '-i', rawVideo,
          '-f', 'lavfi',
          '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first:weights=1 0[aout]',
          '-map', '0:v:0',
          '-map', '[aout]',
          '-vf', vf,
          '-af', 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo',
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-t', String(scene.durationSeconds),
          normVideo,
        ]).catch(async () => {
          await runFfmpeg([
            '-y',
            '-i', rawVideo,
            '-f', 'lavfi',
            '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
            '-map', '0:v:0',
            '-map', '1:a:0',
            '-vf', vf,
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-t', String(scene.durationSeconds),
            normVideo,
          ]);
        });
      } else {
        // Generate silent audio track so concat stays aligned across scenes
        await runFfmpeg([
          '-y',
          '-i', rawVideo,
          '-f', 'lavfi',
          '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-vf', vf,
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-t', String(scene.durationSeconds),
          normVideo,
        ]);
      }

      normalizedClips.push(normVideo);
    }

    const concatListPath = path.join(workDir, 'concat.txt');
    const concatContent = normalizedClips
      .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
      .join('\n');
    await fs.writeFile(concatListPath, concatContent, 'utf8');

    const assembledPath = path.join(workDir, 'assembled.mp4');
    try {
      await runFfmpeg([
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', concatListPath,
        '-c', 'copy',
        '-movflags', '+faststart',
        assembledPath,
      ]);
    } catch {
      await runFfmpeg([
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', concatListPath,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-c:a', 'aac',
        '-movflags', '+faststart',
        assembledPath,
      ]);
    }

    let finalPath = assembledPath;

    if (options.backgroundMusicUrl || options.backgroundMusicBuffer) {
      const musicPath = path.join(workDir, options.backgroundMusicBuffer ? 'music.wav' : 'music.mp3');
      if (options.backgroundMusicBuffer) {
        await fs.writeFile(musicPath, options.backgroundMusicBuffer);
      } else if (options.backgroundMusicUrl) {
        await downloadToFile(options.backgroundMusicUrl, musicPath);
      }
      const mixedPath = path.join(workDir, 'mixed.mp4');
      const mVol = options.musicVolume ?? 0.16;
      const vVol = options.voiceVolume ?? 1.0;

      await runFfmpeg([
        '-y',
        '-i', finalPath,
        '-stream_loop', '-1',
        '-i', musicPath,
        '-filter_complex',
        `[0:a]volume=${vVol}[a0];[1:a]volume=${mVol}[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        '-map', '0:v',
        '-map', '[aout]',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-shortest',
        mixedPath,
      ]);
      finalPath = mixedPath;
    }

    const totalDurationSeconds = options.scenes.reduce((acc, s) => acc + s.durationSeconds, 0);
    const srtContent = generateSrtSubtitles(options.scenes);
    const skipSlowSubtitleBurn = Boolean(process.env.VERCEL && totalDurationSeconds > 45);
    if (options.includeCaptions && srtContent.trim() && !skipSlowSubtitleBurn) {
      const srtPath = path.join(workDir, 'captions.srt');
      await fs.writeFile(srtPath, srtContent, 'utf8');
      const captionedPath = path.join(workDir, 'captioned.mp4');
      const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      try {
        await runFfmpeg([
          '-y',
          '-i', finalPath,
          '-vf', `subtitles='${escapedSrt}':force_style='FontName=DejaVu Sans,FontSize=15,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=1,MarginV=22'`,
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-c:a', 'copy',
          captionedPath,
        ]);
        finalPath = captionedPath;
      } catch (subErr) {
        // Minimal Linux containers may omit libass/fontconfig; keep clean stitched video
        console.warn('[ffmpeg-subtitles] Skipping burned captions:', subErr instanceof Error ? subErr.message : subErr);
      }
    }

    let outputBuffer = await fs.readFile(finalPath);
    const maxSafeBytes = 42 * 1024 * 1024;
    if (R2StorageService.isSupabaseStorageEnabled() && outputBuffer.byteLength > maxSafeBytes) {
      const compactPath = path.join(workDir, 'compact.mp4');
      const targetVideoKbps = Math.max(350, Math.min(1100, Math.floor((maxSafeBytes * 8) / Math.max(1, totalDurationSeconds) / 1000) - 110));
      await runFfmpeg([
        '-y',
        '-i', finalPath,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-b:v', `${targetVideoKbps}k`,
        '-maxrate', `${Math.round(targetVideoKbps * 1.25)}k`,
        '-bufsize', `${targetVideoKbps * 2}k`,
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '96k',
        '-movflags', '+faststart',
        compactPath,
      ]);
      outputBuffer = await fs.readFile(compactPath);
    }

    return {
      outputBuffer,
      srtContent,
      totalDurationSeconds,
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
