import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

// Load monorepo root .env / .env.local if present so a single root .env configures both web and worker
for (const fileName of ['.env', '.env.local']) {
  const rootEnvPath = path.resolve(__dirname, '../../', fileName);
  if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(rootEnvPath);
  }
}

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '../../'),
  outputFileTracingExcludes: {
    '/**/*': [
      '**/.next/cache/**/*',
      '.next/cache/**/*',
      'apps/web/.next/cache/**/*',
      '../../apps/web/.next/cache/**/*',
      '**/.git/**/*',
      '**/storage/**/*',
    ],
  },
  outputFileTracingIncludes: {
    '/api/v1/storyboards/generate': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
      '../../packages/media/assets/**/*',
    ],
    '/api/v1/videos/**/*': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
      '../../packages/media/assets/**/*',
    ],
    '/api/v1/director/generate': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
      '../../packages/media/assets/**/*',
    ],
    '/api/v1/product-ads/generate': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
      '../../packages/media/assets/**/*',
    ],
    '/api/v1/scenes/**/*': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
      '../../packages/media/assets/**/*',
    ],
    '/api/v1/render': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
      '../../packages/media/assets/**/*',
    ],
    '/api/v1/talking-photo/generate': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
      '../../packages/media/assets/**/*',
    ],
  },
  serverExternalPackages: [
    '@ffmpeg-installer/ffmpeg',
    'sharp',
    'msedge-tts',
    'bullmq',
    'ioredis',
    'pg',
  ],
  transpilePackages: [
    '@hartitudeh/shared',
    '@hartitudeh/db',
    '@hartitudeh/ai-adapters',
    '@hartitudeh/media',
  ],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
    ],
  },
};

export default nextConfig;
