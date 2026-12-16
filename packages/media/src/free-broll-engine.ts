import type { AspectRatio } from '@hartitudeh/shared';

export interface StockMediaResult {
  kind: 'video' | 'image';
  url: string;
  buffer: Buffer;
  mimeType: string;
  source: 'pexels' | 'pixabay' | 'pollinations';
  width?: number;
  height?: number;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'for', 'with', 'into', 'from', 'that', 'this', 'these', 'those',
  'create', 'make', 'generate', 'build', 'good', 'great', 'best', 'proper', 'video', 'videos', 'clip', 'clips',
  'b-roll', 'b-rolls', 'broll', 'brolls', 'software', 'target', 'length', 'about', 'seconds', 'second', 'minutes',
  'minute', 'like', 'said', 'everything', 'really', 'just', 'not', 'very', 'more', 'most', 'way', 'our', 'your',
  'their', 'they', 'we', 'you', 'starts', 'until', 'flows', 'well', 'revealed', 'important', 'focus',
  'should', 'must', 'will', 'can', 'have', 'has', 'had', 'are', 'is', 'was', 'were', 'be', 'been', 'being',
  'page', 'main', 'outdated', 'also', 'than', 'what', 'cinematic', 'marketing', 'commercial', 'style', 'high',
  'contrast', 'lighting', 'studio', 'scene', 'visual', 'hyped', 'hype', '16:9', '9:16', '1:1', '4:5',
]);

export function hasStockVideoApiConfigured(): boolean {
  return Boolean(process.env.PEXELS_API_KEY?.trim() || process.env.PIXABAY_API_KEY?.trim());
}

/**
 * Extracts 2-4 crisp search terms suited for stock video APIs from a descriptive scene prompt.
 */
export function extractStockSearchKeywords(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');
  const tokens: string[] = [];
  for (const word of cleaned.split(/\s+/)) {
    if (word.length < 3 || /^\d+$/.test(word) || STOP_WORDS.has(word)) continue;
    if (!tokens.includes(word)) tokens.push(word);
    if (tokens.length >= 4) break;
  }
  return tokens.length > 0 ? tokens.join(' ') : 'modern technology business';
}

function getOrientation(aspectRatio: AspectRatio): 'landscape' | 'portrait' | 'square' {
  if (aspectRatio === '9:16' || aspectRatio === '4:5') return 'portrait';
  if (aspectRatio === '1:1') return 'square';
  return 'landscape';
}

async function fetchBufferWithTimeout(
  url: string,
  timeoutMs = 15000,
  headers?: Record<string, string>
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 1024) return null;
    return { buffer: Buffer.from(arr), contentType };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function tryPexelsVideo(
  queryText: string,
  aspectRatio: AspectRatio,
  usedUrls: Set<string>
): Promise<StockMediaResult | null> {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey) return null;

  const orientation = getOrientation(aspectRatio);
  const searchUrl = `https://api.pexels.com/videos/search?query=${encodeURIComponent(queryText)}&per_page=8&orientation=${orientation}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(searchUrl, {
      signal: controller.signal,
      headers: { Authorization: apiKey },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      videos?: Array<{
        id: number;
        video_files?: Array<{ link: string; file_type?: string; width?: number; height?: number }>;
      }>;
    };

    for (const vid of json.videos ?? []) {
      const candidates = (vid.video_files ?? [])
        .filter((f) => f.link && (!f.file_type || f.file_type.includes('mp4')) && (f.width ?? 0) >= 640 && (f.width ?? 0) <= 1920)
        .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
      const picked = candidates.find((c) => !usedUrls.has(c.link)) ?? candidates[0];
      if (!picked || usedUrls.has(picked.link)) continue;

      const downloaded = await fetchBufferWithTimeout(picked.link, 22000);
      if (!downloaded || !downloaded.contentType.includes('video')) continue;

      usedUrls.add(picked.link);
      return {
        kind: 'video',
        url: picked.link,
        buffer: downloaded.buffer,
        mimeType: 'video/mp4',
        source: 'pexels',
        width: picked.width,
        height: picked.height,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function queryPixabayVideosOnce(
  apiKey: string,
  queryText: string,
  aspectRatio: AspectRatio,
  videoType: 'film' | 'all',
  usedUrls: Set<string>
): Promise<StockMediaResult | null> {
  const searchUrl = `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(queryText)}&video_type=${videoType}&per_page=10&safesearch=true`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(searchUrl, { signal: controller.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      hits?: Array<{
        id: number;
        videos?: {
          large?: { url: string; width: number; height: number; size?: number };
          medium?: { url: string; width: number; height: number; size?: number };
          small?: { url: string; width: number; height: number; size?: number };
        };
      }>;
    };

    const wantPortrait = aspectRatio === '9:16' || aspectRatio === '4:5';
    for (const hit of json.hits ?? []) {
      const hitKey = `pixabay-video:${hit.id}`;
      if (usedUrls.has(hitKey)) continue;

      const med = hit.videos?.medium;
      const small = hit.videos?.small;
      const large = hit.videos?.large;
      const file =
        med?.url && (med.size ?? 0) <= 25_000_000
          ? med
          : large?.url && (large.size ?? 0) <= 25_000_000
          ? large
          : small;
      if (!file?.url || usedUrls.has(file.url)) continue;
      if (wantPortrait && file.width > file.height * 1.9) continue;

      const downloaded = await fetchBufferWithTimeout(file.url, 22000);
      if (!downloaded) continue;
      if (!downloaded.contentType.includes('video') && !downloaded.contentType.includes('octet-stream')) continue;

      usedUrls.add(hitKey);
      usedUrls.add(file.url);
      return {
        kind: 'video',
        url: file.url,
        buffer: downloaded.buffer,
        mimeType: 'video/mp4',
        source: 'pixabay',
        width: file.width,
        height: file.height,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function tryPixabayVideo(
  queryText: string,
  aspectRatio: AspectRatio,
  usedUrls: Set<string>
): Promise<StockMediaResult | null> {
  const apiKey = process.env.PIXABAY_API_KEY?.trim();
  if (!apiKey) return null;

  // Prefer live-action film clips first, then broader video catalog, then shorter 2-word query
  const filmMatch = await queryPixabayVideosOnce(apiKey, queryText, aspectRatio, 'film', usedUrls);
  if (filmMatch) return filmMatch;

  const allMatch = await queryPixabayVideosOnce(apiKey, queryText, aspectRatio, 'all', usedUrls);
  if (allMatch) return allMatch;

  const shortQuery = queryText.split(/\s+/).slice(0, 2).join(' ');
  if (shortQuery && shortQuery !== queryText) {
    return queryPixabayVideosOnce(apiKey, shortQuery, aspectRatio, 'all', usedUrls);
  }
  return null;
}

/**
 * Fetches real HD moving stock B-roll video clips from Pexels/Pixabay when configured.
 * Deliberately avoids noisy random Flickr/Openverse photo dumps so brand videos stay clean.
 */
export async function fetchFreeBrollAsset(params: {
  query: string;
  aspectRatio: AspectRatio;
  usedUrls?: Set<string>;
  allowPollinationsFallback?: boolean;
}): Promise<StockMediaResult | null> {
  if (process.env.DISABLE_REMOTE_FREE_IMAGES === 'true') {
    return null;
  }

  const usedUrls = params.usedUrls ?? new Set<string>();
  const keywords = extractStockSearchKeywords(params.query);

  const pexels = await tryPexelsVideo(keywords, params.aspectRatio, usedUrls);
  if (pexels) return pexels;

  const pixabay = await tryPixabayVideo(keywords, params.aspectRatio, usedUrls);
  if (pixabay) return pixabay;

  if (hasStockVideoApiConfigured() && keywords !== 'modern business technology') {
    const pexelsBroad = await tryPexelsVideo('modern business technology', params.aspectRatio, usedUrls);
    if (pexelsBroad) return pexelsBroad;
    const pixabayBroad = await tryPixabayVideo('modern business technology', params.aspectRatio, usedUrls);
    if (pixabayBroad) return pixabayBroad;
  }

  return null;
}
