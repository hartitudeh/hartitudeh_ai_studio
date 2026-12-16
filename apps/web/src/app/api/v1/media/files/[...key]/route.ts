import fs from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { R2StorageService } from '@hartitudeh/media';

function guessContentType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await params;
    const relKey = key.map(decodeURIComponent).join('/');
    const filePath = R2StorageService.getLocalFilePath(relKey);
    const contentType = guessContentType(filePath);
    const range = req.headers.get('range');

    let stat: Awaited<ReturnType<typeof fs.stat>> | null = null;
    try {
      stat = await fs.stat(filePath);
    } catch {
      stat = null;
    }

    if (!stat) {
      const cloudBuf = await R2StorageService.downloadBuffer(relKey);
      if (!cloudBuf) {
        return NextResponse.json({ error: 'Media file not found.' }, { status: 404 });
      }
      if (range) {
        const match = range.match(/bytes=(\d+)-(\d*)/);
        const start = match ? Number(match[1]) : 0;
        const end = match && match[2] ? Math.min(cloudBuf.byteLength - 1, Number(match[2])) : cloudBuf.byteLength - 1;
        const sliced = cloudBuf.subarray(start, end + 1);
        return new NextResponse(new Uint8Array(sliced), {
          status: 206,
          headers: {
            'Content-Range': `bytes ${start}-${end}/${cloudBuf.byteLength}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(sliced.byteLength),
            'Content-Type': contentType,
            'Cache-Control': 'private, max-age=3600',
          },
        });
      }
      return new NextResponse(new Uint8Array(cloudBuf), {
        status: 200,
        headers: {
          'Content-Length': String(cloudBuf.byteLength),
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=3600',
        },
      });
    }

    if (range) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      const start = match ? Number(match[1]) : 0;
      const end = match && match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
      const chunkSize = end - start + 1;

      const fh = await fs.open(filePath, 'r');
      const buf = Buffer.alloc(chunkSize);
      await fh.read(buf, 0, chunkSize, start);
      await fh.close();

      return new NextResponse(buf, {
        status: 206,
        headers: {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(chunkSize),
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=3600',
        },
      });
    }

    const buf = await fs.readFile(filePath);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Length': String(stat.size),
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Media file not found.' }, { status: 404 });
  }
}
