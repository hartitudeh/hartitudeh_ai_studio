import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { processGenerationJob, type GenerationQueuePayload } from './processors/generation.ts';

for (const fileName of ['.env', '.env.local']) {
  const rootEnvPath = path.resolve(import.meta.dirname, '../../../', fileName);
  if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(rootEnvPath);
  }
}

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const concurrency = Number(process.env.WORKER_CONCURRENCY || 4);

const connection = new IORedis(redisUrl, {
  maxRetriesPerRequest: null,
});

console.log(`[worker] Starting Hartitudeh AI Video Worker (concurrency=${concurrency})...`);

const generationWorker = new Worker<GenerationQueuePayload>(
  'ai-generation',
  async (job) => {
    console.log(`[worker] Processing job ${job.id} (${job.data.jobType})`);
    await processGenerationJob(job.data);
  },
  {
    connection,
    concurrency,
  }
);

const renderWorker = new Worker<GenerationQueuePayload>(
  'video-render',
  async (job) => {
    console.log(`[worker] Rendering export job ${job.id} (project=${job.data.projectId})`);
    await processGenerationJob(job.data);
  },
  {
    connection,
    concurrency: Math.max(1, Math.floor(concurrency / 2)),
  }
);

for (const w of [generationWorker, renderWorker]) {
  w.on('completed', (job) => {
    console.log(`[worker] Job ${job.id} completed.`);
  });
  w.on('failed', (job, err) => {
    console.error(`[worker] Job ${job?.id} failed:`, err.message);
  });
}

async function shutdown() {
  console.log('[worker] Shutting down gracefully...');
  await generationWorker.close();
  await renderWorker.close();
  await connection.quit();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
