import { spawn } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AspectRatio, VideoResolution, VideoStyle } from '@hartitudeh/shared';
import { resolveFfmpegPath } from './ffmpeg-assembler.ts';
import { fetchFreeBrollAsset, type StockMediaResult } from './free-broll-engine.ts';
import { findMonorepoRoot, R2StorageService } from './r2.ts';

let sharpPromise: Promise<typeof import('sharp')> | null = null;
let fontConfigInitialized = false;

function ensureLinuxFontConfig(): void {
  if (fontConfigInitialized) return;
  fontConfigInitialized = true;
  if (process.platform !== 'linux' || fsSync.existsSync('/etc/fonts/fonts.conf')) {
    return;
  }

  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const root = findMonorepoRoot();
  const fontCandidates = [
    path.resolve(moduleDir, '../assets/fonts/NotoSans-Regular.ttf'),
    path.join(root, 'packages', 'media', 'assets', 'fonts', 'NotoSans-Regular.ttf'),
    path.join(process.cwd(), 'packages', 'media', 'assets', 'fonts', 'NotoSans-Regular.ttf'),
    '/var/task/packages/media/assets/fonts/NotoSans-Regular.ttf',
  ];
  const fontFile = fontCandidates.find((p) => fsSync.existsSync(p));
  if (!fontFile) return;

  try {
    const fcDir = path.join(os.tmpdir(), 'hartitudeh-fontconfig');
    fsSync.mkdirSync(fcDir, { recursive: true });
    const confPath = path.join(fcDir, 'fonts.conf');
    const fontDir = path.dirname(fontFile);
    const confXml = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <dir>${fontDir}</dir>
  <cachedir>${path.join(fcDir, 'cache')}</cachedir>
  <config></config>
</fontconfig>\n`;
    fsSync.writeFileSync(confPath, confXml, 'utf8');
    process.env.FONTCONFIG_FILE = confPath;
    process.env.FONTCONFIG_PATH = fcDir;
  } catch {
    // Non-fatal fallback
  }
}

async function getSharp(): Promise<typeof import('sharp')['default']> {
  ensureLinuxFontConfig();
  if (!sharpPromise) {
    sharpPromise = import('sharp');
  }
  const mod = await sharpPromise;
  return mod.default;
}

function getDimensions(aspectRatio: AspectRatio, resolution: VideoResolution): { width: number; height: number } {
  const scale = resolution === '4k' ? 1.5 : resolution === '720p' ? 0.6667 : 1;
  const base: Record<AspectRatio, [number, number]> = {
    '16:9': [1920, 1080],
    '9:16': [1080, 1920],
    '1:1': [1080, 1080],
    '4:5': [1080, 1350],
  };
  const [bw, bh] = base[aspectRatio] ?? [1920, 1080];
  const even = (n: number) => Math.max(480, Math.round((n * scale) / 2) * 2);
  return { width: even(bw), height: even(bh) };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeDisplayHeadline(raw: string): string {
  const cleaned = raw
    .replace(/\bcreate\s+\d+\s+(?:good\s+)?videos?\s+(?:for\s+)?/gi, '')
    .replace(/\btarget\s+length\s+is[^.!?]*/gi, '')
    .replace(/\blike\s+i\s+said[^.!?]*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const text = cleaned || 'Hartitudeh Studio';
  return text.length > 52 ? `${text.slice(0, 49).trim()}...` : text;
}

function toTitlePhrase(text: string): string {
  const clean = sanitizeDisplayHeadline(text);
  // Keep natural casing if already mixed case, otherwise format cleanly for editorial look
  if (clean === clean.toUpperCase()) {
    return clean
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return clean;
}

function splitEditorialTwoTone(phrase: string): { lead: string; accent: string } {
  const words = toTitlePhrase(phrase).split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { lead: words[0] ?? 'Elevate', accent: 'Today' };
  const splitIdx = Math.max(1, words.length - (words.length >= 4 ? 2 : 1));
  return {
    lead: words.slice(0, splitIdx).join(' '),
    accent: words.slice(splitIdx).join(' '),
  };
}

function wrapWords(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) {
      cur = (cur + ' ' + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

type BeatMotif = 'problem' | 'currency' | 'benefits' | 'cta' | 'reveal';

function detectBeatMotif(headline: string, prompt: string): BeatMotif {
  const h = headline.toLowerCase();
  const text = `${headline} ${prompt}`.toLowerCase();
  if (/currenc|usd|eur|gbp|ngn|payment|checkout|get paid/.test(h)) return 'currency';
  if (/old way|cost|settle|broken|manual|slow|outdated|bottleneck|limit/.test(h)) return 'problem';
  if (/start with|today|discover|elevate|cta|join|launch now|try now/.test(h)) return 'cta';
  if (/benefit|growth|scale|speed|result|difference|momentum/.test(h)) return 'benefits';
  if (/currenc|payment|fx|cross-border/.test(text)) return 'currency';
  return 'reveal';
}

async function fetchLocalOrBuffer(url: string): Promise<{ buffer: Buffer; mime: string } | null> {
  try {
    if (url.startsWith('/api/v1/media/files/')) {
      const relKey = decodeURIComponent(url.replace('/api/v1/media/files/', ''));
      const localPath = R2StorageService.getLocalFilePath(relKey);
      const buffer = await fs.readFile(localPath);
      const ext = path.extname(localPath).toLowerCase();
      const mime = ext === '.mp4' || ext === '.webm' || ext === '.mov' ? 'video/mp4' : 'image/png';
      return { buffer, mime };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const mime = (res.headers.get('content-type') || '').toLowerCase();
      return { buffer: Buffer.from(await res.arrayBuffer()), mime };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

function runFfmpeg(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const bin = resolveFfmpegPath();
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', (err) => reject(new Error(`FFmpeg failed (${bin}): ${err.message}`)));
    child.on('close', (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(`FFmpeg exited ${code}: ${stderr.slice(-800)}`));
    });
  });
}

/**
 * Probes exact duration in seconds of an audio buffer using FFmpeg stderr output.
 */
export async function probeAudioBufferDuration(audioBuffer: Buffer): Promise<number> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hartitudeh-probe-'));
  try {
    const filePath = path.join(workDir, 'probe.mp3');
    await fs.writeFile(filePath, audioBuffer);
    const bin = resolveFfmpegPath();
    const stderr = await new Promise<string>((resolve) => {
      const child = spawn(bin, ['-i', filePath], { stdio: ['ignore', 'pipe', 'pipe'] });
      let errText = '';
      child.stderr.on('data', (d) => {
        errText += d.toString();
      });
      child.on('close', () => resolve(errText));
      child.on('error', () => resolve(''));
    });
    const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (!m) return 0;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function buildZoompanFilter(params: {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  cameraMovement?: string;
}): string {
  const { width, height, fps, totalFrames, cameraMovement } = params;
  const scaleW = Math.round(width * 1.18);
  const scaleH = Math.round(height * 1.18);

  switch (cameraMovement) {
    case 'zoom_out':
      return `scale=${scaleW}:${scaleH},zoompan=z='max(1.12-on*0.0012,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps},setsar=1,format=yuv420p`;
    case 'pan_left':
      return `scale=${scaleW}:${scaleH},zoompan=z='1.10':x='max(0,(iw-iw/zoom)*(1-on/${Math.max(1, totalFrames)}))':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps},setsar=1,format=yuv420p`;
    case 'pan_right':
      return `scale=${scaleW}:${scaleH},zoompan=z='1.10':x='min(iw-iw/zoom,(iw-iw/zoom)*(on/${Math.max(1, totalFrames)}))':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps},setsar=1,format=yuv420p`;
    default:
      return `scale=${scaleW}:${scaleH},zoompan=z='min(zoom+0.0012,1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps},setsar=1,format=yuv420p`;
  }
}

/**
 * Generates an editorial ad overlay matching high-converting B-roll promo style:
 * - Left-aligned dark vignette scrim + optional gold italic step number (01, 02...)
 * - Two-tone crisp white + warm gold italic accent typography
 * - Context badges (USD/EUR/GBP/NGN strip on multi-currency beats, CTA pill on final beat)
 * - Or bold full-screen crimson/brand impact interstitial card
 */
function buildEditorialOverlaySvg(params: {
  width: number;
  height: number;
  headline: string;
  prompt: string;
  stepLabel?: string;
  isImpactCard?: boolean;
  hasRealVideoBroll: boolean;
  hasBackgroundImage: boolean;
}): string {
  const { width, height, headline, prompt, stepLabel, isImpactCard, hasRealVideoBroll, hasBackgroundImage } = params;
  const motif = detectBeatMotif(headline, prompt);
  const { lead, accent } = splitEditorialTwoTone(headline);

  if (isImpactCard || (!hasRealVideoBroll && !hasBackgroundImage && (motif === 'cta' || motif === 'reveal'))) {
    // Full-screen dramatic crimson/indigo editorial impact card (reference style at 00:33 / 00:42)
    const isCrimson = motif === 'cta' || motif === 'reveal';
    const bgA = isCrimson ? '#7f1d1d' : '#0f172a';
    const bgB = isCrimson ? '#140507' : '#050814';
    const eyebrow = motif === 'cta' ? 'Ready to Transform Your Brand?' : 'Introducing Your Upgrade';
    const titleSize = Math.round(Math.min(width, height) * 0.088);
    const subSize = Math.round(Math.min(width, height) * 0.036);
    const leadLines = wrapWords(lead, 18, 2);
    const baseTitleY = Math.round(height * 0.44);

    const ctaPill =
      motif === 'cta'
        ? `
        <rect x="${Math.round(width * 0.5 - width * 0.16)}" y="${Math.round(height * 0.67)}" width="${Math.round(width * 0.32)}" height="${Math.round(height * 0.09)}" rx="${Math.round(height * 0.045)}" fill="#f59e0b" />
        <text x="50%" y="${Math.round(height * 0.67 + height * 0.056)}" text-anchor="middle" fill="#111827" font-family="Noto Sans, Segoe UI, Arial, sans-serif" font-size="${Math.round(height * 0.029)}" font-weight="900">Get Started Today →</text>
      `
        : '';

    return `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="impBg" cx="50%" cy="42%" r="68%">
            <stop offset="0%" stop-color="${bgA}" />
            <stop offset="100%" stop-color="${bgB}" />
          </radialGradient>
        </defs>
        <rect width="${width}" height="${height}" fill="url(#impBg)" />
        <text x="50%" y="${Math.round(height * 0.31)}" text-anchor="middle" fill="#fde68a" font-family="Noto Sans, Georgia, serif" font-style="italic" font-size="${subSize}" font-weight="600">${escapeXml(eyebrow)}</text>
        ${leadLines
          .map(
            (ln, idx) =>
              `<text x="50%" y="${baseTitleY + idx * Math.round(titleSize * 1.08)}" text-anchor="middle" fill="#ffffff" font-family="Noto Sans, Segoe UI, Arial, sans-serif" font-size="${titleSize}" font-weight="900" letter-spacing="-1">${escapeXml(ln)}</text>`
          )
          .join('\n')}
        <text x="50%" y="${baseTitleY + leadLines.length * Math.round(titleSize * 1.08)}" text-anchor="middle" fill="#fbbf24" font-family="Noto Sans, Georgia, serif" font-style="italic" font-size="${Math.round(titleSize * 0.86)}" font-weight="700">${escapeXml(accent)}</text>
        ${ctaPill}
      </svg>
    `;
  }

  // Left-aligned editorial typography overlay over real moving B-roll (reference style 00:00-00:31)
  const leftX = Math.round(width * 0.065);
  const titleSize = Math.round(Math.min(width, height) * 0.054);
  const lineH = Math.round(titleSize * 1.18);
  const leadLines = wrapWords(lead, width > height ? 20 : 14, 2);
  const startY = Math.round(height * 0.44);

  const stepMarkup = stepLabel
    ? `<text x="${leftX}" y="${startY - Math.round(titleSize * 1.05)}" fill="#f59e0b" font-family="Noto Sans, Georgia, serif" font-style="italic" font-size="${Math.round(titleSize * 0.62)}" font-weight="700">${escapeXml(stepLabel)}</text>`
    : '';

  const leadSvg = leadLines
    .map(
      (ln, idx) =>
        `<text x="${leftX}" y="${startY + idx * lineH}" fill="#ffffff" font-family="Noto Sans, Segoe UI, Arial, sans-serif" font-size="${titleSize}" font-weight="800">${escapeXml(ln)}</text>`
    )
    .join('\n');

  const accentY = startY + leadLines.length * lineH;
  const accentSvg = `<text x="${leftX}" y="${accentY}" fill="#fbbf24" font-family="Noto Sans, Georgia, serif" font-style="italic" font-size="${Math.round(titleSize * 1.04)}" font-weight="700">${escapeXml(accent)}</text>`;

  // Optional clean currency badges when multi-currency beat plays
  const currencyStrip =
    motif === 'currency'
      ? ['USD $', 'EUR €', 'GBP £', 'NGN ₦']
          .map((code, i) => {
            const px = leftX + i * Math.round(width * 0.11);
            const py = accentY + Math.round(height * 0.05);
            const pw = Math.round(width * 0.095);
            return `
              <rect x="${px}" y="${py}" width="${pw}" height="38" rx="10" fill="#090d16" fill-opacity="0.78" stroke="#f59e0b" stroke-opacity="0.75" stroke-width="1.5" />
              <text x="${px + Math.round(pw / 2)}" y="${py + 25}" text-anchor="middle" fill="#fde68a" font-family="Noto Sans, Segoe UI, Arial, sans-serif" font-size="16" font-weight="800">${code}</text>
            `;
          })
          .join('\n')
      : '';

  const ctaButton =
    motif === 'cta'
      ? `
        <rect x="${leftX}" y="${accentY + Math.round(height * 0.055)}" width="${Math.round(width * 0.24)}" height="50" rx="25" fill="#f59e0b" />
        <text x="${leftX + Math.round(width * 0.12)}" y="${accentY + Math.round(height * 0.055) + 32}" text-anchor="middle" fill="#111827" font-family="Noto Sans, Segoe UI, Arial, sans-serif" font-size="20" font-weight="900">Get Started Now →</text>
      `
      : '';

  const scrimFill = hasRealVideoBroll || hasBackgroundImage
    ? `<defs>
        <linearGradient id="leftScrim" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#05060a" stop-opacity="0.86" />
          <stop offset="48%" stop-color="#05060a" stop-opacity="0.52" />
          <stop offset="82%" stop-color="#05060a" stop-opacity="0.08" />
        </linearGradient>
        <linearGradient id="btmScrim" x1="0%" y1="65%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#05060a" stop-opacity="0" />
          <stop offset="100%" stop-color="#05060a" stop-opacity="0.72" />
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#leftScrim)" />
      <rect width="${width}" height="${height}" fill="url(#btmScrim)" />`
    : `<defs>
        <linearGradient id="studioBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#090a12" />
          <stop offset="100%" stop-color="#1c1229" />
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#studioBg)" />`;

  return `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      ${scrimFill}
      ${stepMarkup}
      ${leadSvg}
      ${accentSvg}
      ${currencyStrip}
      ${ctaButton}
    </svg>
  `;
}

async function createRoundedMaskPng(destPath: string, w: number, h: number, radius = 20): Promise<void> {
  const maskSvg = `
    <svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${w}" height="${h}" fill="#000000" />
      <rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" ry="${radius}" fill="#ffffff" />
    </svg>
  `;
  const sharp = await getSharp();
  await sharp(Buffer.from(maskSvg)).grayscale().png().toFile(destPath);
}

export async function renderFreeMarketingVideo(params: {
  prompt: string;
  style?: VideoStyle;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  durationSeconds: number;
  sourceImageUrl?: string;
  presenterVideoUrl?: string;
  presenterMode?: 'fullscreen' | 'pip' | 'none';
  presenterStartSeconds?: number;
  headline?: string;
  stepLabel?: string;
  isImpactCard?: boolean;
  audioBuffer?: Buffer;
  minAudioDurationSeconds?: number;
  cameraMovement?: string;
  usedBrollUrls?: Set<string>;
  preFetchedStockMedia?: StockMediaResult | null;
  allowPollinationsFallback?: boolean;
  suppressFooter?: boolean;
  preset?: 'ultrafast' | 'superfast' | 'veryfast';
}): Promise<{ videoBuffer: Buffer; durationSeconds: number; brollSource: string }> {
  const sharp = await getSharp();
  const encoderPreset = params.preset ?? 'veryfast';
  const crfValue = encoderPreset === 'ultrafast' ? '27' : '25';
  const { width, height } = getDimensions(params.aspectRatio, params.resolution);

  let audioDuration = params.minAudioDurationSeconds ?? 0;
  if (params.audioBuffer && audioDuration <= 0) {
    audioDuration = await probeAudioBufferDuration(params.audioBuffer);
  }
  const duration = Math.min(300, Math.max(4, Math.ceil(Math.max(params.durationSeconds, audioDuration + 0.35))));

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hartitudeh-free-video-'));
  try {
    const presenterMedia = params.presenterVideoUrl
      ? await fetchLocalOrBuffer(params.presenterVideoUrl)
      : null;
    const hasPresenterVideo = Boolean(presenterMedia && presenterMedia.mime.includes('video'));
    const presenterMode = hasPresenterVideo ? params.presenterMode ?? 'pip' : 'none';
    const presenterOffset = Math.max(0, params.presenterStartSeconds ?? 0);

    let stockMedia: StockMediaResult | null = null;
    let userImageBuffer: Buffer | null = null;
    if (params.sourceImageUrl) {
      const fetched = await fetchLocalOrBuffer(params.sourceImageUrl);
      if (fetched && fetched.mime.startsWith('image/')) {
        userImageBuffer = fetched.buffer;
      }
    }

    if (!userImageBuffer && !params.isImpactCard && presenterMode !== 'fullscreen') {
      stockMedia =
        params.preFetchedStockMedia !== undefined
          ? params.preFetchedStockMedia
          : await fetchFreeBrollAsset({
              query: params.prompt,
              aspectRatio: params.aspectRatio,
              usedUrls: params.usedBrollUrls,
              allowPollinationsFallback: params.allowPollinationsFallback,
            });
    }

    const brollSource =
      presenterMode === 'fullscreen'
        ? 'presenter_fullscreen'
        : params.isImpactCard
        ? 'impact_card'
        : stockMedia?.source ?? (userImageBuffer ? 'user_image' : 'motion_graphics');

    const outPath = path.join(workDir, 'output.mp4');
    const fps = 24;

    const overlaySvg = buildEditorialOverlaySvg({
      width,
      height,
      headline: params.headline || params.prompt,
      prompt: params.prompt,
      stepLabel: params.stepLabel,
      isImpactCard: params.isImpactCard,
      hasRealVideoBroll: Boolean(stockMedia?.kind === 'video' || presenterMode === 'fullscreen'),
      hasBackgroundImage: Boolean(userImageBuffer),
    });

    if (presenterMode === 'fullscreen' && presenterMedia) {
      const presPath = path.join(workDir, 'presenter.mp4');
      await fs.writeFile(presPath, presenterMedia.buffer);
      const overlayPath = path.join(workDir, 'overlay.png');
      await sharp(Buffer.from(overlaySvg)).png().toFile(overlayPath);

      const filterComplex = `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps}[bg];[bg][1:v]overlay=0:0,format=yuv420p[vout]`;

      if (params.audioBuffer) {
        const audioPath = path.join(workDir, 'voice.mp3');
        await fs.writeFile(audioPath, params.audioBuffer);
        await runFfmpeg([
          '-y',
          '-stream_loop', '-1',
          '-ss', String(presenterOffset),
          '-i', presPath,
          '-i', overlayPath,
          '-i', audioPath,
          '-filter_complex', filterComplex,
          '-map', '[vout]',
          '-map', '2:a:0',
          '-af', 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad',
          '-c:v', 'libx264',
          '-preset', encoderPreset,
          '-crf', crfValue,
          '-maxrate', '1300k',
          '-bufsize', '2600k',
          '-pix_fmt', 'yuv420p',
          '-video_track_timescale', '24000',
          '-c:a', 'aac',
          '-b:a', '128k',
          '-ar', '44100',
          '-ac', '2',
          '-t', String(duration),
          '-movflags', '+faststart',
          outPath,
        ]);
      } else {
        await runFfmpeg([
          '-y',
          '-stream_loop', '-1',
          '-ss', String(presenterOffset),
          '-i', presPath,
          '-i', overlayPath,
          '-filter_complex', filterComplex,
          '-map', '[vout]',
          '-map', '0:a?',
          '-c:v', 'libx264',
          '-preset', encoderPreset,
          '-c:a', 'aac',
          '-t', String(duration),
          '-movflags', '+faststart',
          outPath,
        ]);
      }
    } else if (stockMedia?.kind === 'video') {
      const brollPath = path.join(workDir, 'broll.mp4');
      await fs.writeFile(brollPath, stockMedia.buffer);

      const overlayPath = path.join(workDir, 'overlay.png');
      await sharp(Buffer.from(overlaySvg)).png().toFile(overlayPath);

      if (presenterMode === 'pip' && presenterMedia) {
        const presPath = path.join(workDir, 'presenter.mp4');
        await fs.writeFile(presPath, presenterMedia.buffer);
        const pipW = Math.round((width * 0.24) / 2) * 2;
        const pipH = Math.round((height * 0.25) / 2) * 2;
        const pipX = width - pipW - Math.round(width * 0.04);
        const pipY = height - pipH - Math.round(height * 0.09);
        const maskPath = path.join(workDir, 'pip-mask.png');
        await createRoundedMaskPng(maskPath, pipW, pipH, 18);

        const filterComplex = `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps}[bg];[bg][1:v]overlay=0:0[txt];[2:v]scale=${pipW}:${pipH}:force_original_aspect_ratio=increase,crop=${pipW}:${pipH},setsar=1,fps=${fps},format=yuva420p[pip];[3:v]format=gray[mask];[pip][mask]alphamerge[pipRound];[txt][pipRound]overlay=${pipX}:${pipY},format=yuv420p[vout]`;

        if (params.audioBuffer) {
          const audioPath = path.join(workDir, 'voice.mp3');
          await fs.writeFile(audioPath, params.audioBuffer);
          await runFfmpeg([
            '-y',
            '-stream_loop', '-1', '-i', brollPath,
            '-i', overlayPath,
            '-stream_loop', '-1', '-ss', String(presenterOffset), '-i', presPath,
            '-i', maskPath,
            '-i', audioPath,
            '-filter_complex', filterComplex,
            '-map', '[vout]',
            '-map', '4:a:0',
            '-af', 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad',
            '-c:v', 'libx264',
            '-preset', encoderPreset,
            '-crf', crfValue,
            '-maxrate', '1300k',
            '-bufsize', '2600k',
            '-pix_fmt', 'yuv420p',
            '-video_track_timescale', '24000',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-ar', '44100',
            '-ac', '2',
            '-b:a', '192k',
            '-t', String(duration),
            '-movflags', '+faststart',
            outPath,
          ]);
        } else {
          await runFfmpeg([
            '-y',
            '-stream_loop', '-1', '-i', brollPath,
            '-i', overlayPath,
            '-stream_loop', '-1', '-ss', String(presenterOffset), '-i', presPath,
            '-i', maskPath,
            '-filter_complex', filterComplex,
            '-map', '[vout]',
            '-map', '2:a?',
            '-c:v', 'libx264',
            '-preset', encoderPreset,
            '-crf', crfValue,
            '-maxrate', '1300k',
            '-bufsize', '2600k',
            '-pix_fmt', 'yuv420p',
            '-video_track_timescale', '24000',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-ar', '44100',
            '-ac', '2',
            '-t', String(duration),
            '-movflags', '+faststart',
            outPath,
          ]);
        }
      } else {
        const filterComplex = `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps}[bg];[bg][1:v]overlay=0:0,format=yuv420p[vout]`;
        if (params.audioBuffer) {
          const audioPath = path.join(workDir, 'voice.mp3');
          await fs.writeFile(audioPath, params.audioBuffer);
          await runFfmpeg([
            '-y',
            '-stream_loop', '-1', '-i', brollPath,
            '-i', overlayPath,
            '-i', audioPath,
            '-filter_complex', filterComplex,
            '-map', '[vout]',
            '-map', '2:a:0',
            '-af', 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad',
            '-c:v', 'libx264',
            '-preset', encoderPreset,
            '-crf', crfValue,
            '-maxrate', '1300k',
            '-bufsize', '2600k',
            '-pix_fmt', 'yuv420p',
            '-video_track_timescale', '24000',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-ar', '44100',
            '-ac', '2',
            '-b:a', '192k',
            '-t', String(duration),
            '-movflags', '+faststart',
            outPath,
          ]);
        } else {
          await runFfmpeg([
            '-y',
            '-stream_loop', '-1', '-i', brollPath,
            '-i', overlayPath,
            '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
            '-filter_complex', filterComplex,
            '-map', '[vout]',
            '-map', '2:a:0',
            '-c:v', 'libx264',
            '-preset', encoderPreset,
            '-crf', crfValue,
            '-maxrate', '1300k',
            '-bufsize', '2600k',
            '-pix_fmt', 'yuv420p',
            '-video_track_timescale', '24000',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-ar', '44100',
            '-ac', '2',
            '-t', String(duration),
            '-movflags', '+faststart',
            outPath,
          ]);
        }
      }
    } else {
      const slidePath = path.join(workDir, 'slide.png');
      if (userImageBuffer) {
        const resizedBg = await sharp(userImageBuffer).resize(width, height, { fit: 'cover' }).toBuffer();
        await sharp(resizedBg)
          .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
          .png()
          .toFile(slidePath);
      } else {
        await sharp(Buffer.from(overlaySvg)).png().toFile(slidePath);
      }

      const totalFrames = duration * fps;
      const vf = buildZoompanFilter({
        width,
        height,
        fps,
        totalFrames,
        cameraMovement: params.cameraMovement,
      });

      if (params.audioBuffer) {
        const audioPath = path.join(workDir, 'voice.mp3');
        await fs.writeFile(audioPath, params.audioBuffer);
        await runFfmpeg([
          '-y',
          '-loop', '1',
          '-i', slidePath,
          '-i', audioPath,
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-vf', vf,
          '-af', 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,apad',
          '-c:v', 'libx264',
          '-preset', encoderPreset,
          '-crf', crfValue,
          '-maxrate', '1300k',
          '-bufsize', '2600k',
          '-pix_fmt', 'yuv420p',
          '-video_track_timescale', '24000',
          '-c:a', 'aac',
          '-b:a', '128k',
          '-ar', '44100',
          '-ac', '2',
          '-t', String(duration),
          '-movflags', '+faststart',
          outPath,
        ]);
      } else {
        await runFfmpeg([
          '-y',
          '-loop', '1',
          '-i', slidePath,
          '-f', 'lavfi',
          '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-vf', vf,
          '-c:v', 'libx264',
          '-preset', encoderPreset,
          '-c:a', 'aac',
          '-t', String(duration),
          '-movflags', '+faststart',
          outPath,
        ]);
      }
    }

    const videoBuffer = await fs.readFile(outPath);
    return { videoBuffer, durationSeconds: duration, brollSource };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
