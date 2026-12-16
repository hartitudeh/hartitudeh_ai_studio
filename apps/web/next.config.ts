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
  outputFileTracingIncludes: {
    '/api/**/*': [
      './node_modules/@ffmpeg-installer/**/*',
      '../../node_modules/@ffmpeg-installer/**/*',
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
