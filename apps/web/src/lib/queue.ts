import { Queue } from 'bullmq';
import IORedis from 'ioredis';

let redisConnection: IORedis | null = null;
let generationQueue: Queue | null = null;
let renderQueue: Queue | null = null;

function getRedis(): IORedis {
  if (!redisConnection) {
    const url = process.env.REDIS_URL || 'redis://localhost:6379';
    redisConnection = new IORedis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
      retryStrategy: () => null,
    });
  }
  return redisConnection;
}

export async function enqueueGenerationJob(payload: {
  generationJobId: string;
  userId: string;
  projectId?: string | null;
  sceneId?: string | null;
  jobType: string;
  modelSlug?: string;
  input: Record<string, unknown>;
  reservedCredits: number;
}): Promise<void> {
  const redis = getRedis();
  if (redis.status !== 'ready') {
    await redis.connect();
  }
  if (!generationQueue) {
    generationQueue = new Queue('ai-generation', { connection: redis });
  }
  await generationQueue.add(payload.jobType, payload, {
    jobId: payload.generationJobId,
    attempts: 3,
    backoff: { type: 'exponential', delay: 3000 },
    removeOnComplete: 500,
    removeOnFail: 1000,
  });
}

export async function enqueueRenderJob(payload: {
  generationJobId: string;
  userId: string;
  projectId: string;
  jobType: 'render_export';
  input: Record<string, unknown>;
  reservedCredits: number;
}): Promise<void> {
  const redis = getRedis();
  if (redis.status !== 'ready') {
    await redis.connect();
  }
  if (!renderQueue) {
    renderQueue = new Queue('video-render', { connection: redis });
  }
  await renderQueue.add('render_export', payload, {
    jobId: payload.generationJobId,
    attempts: 2,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: 500,
    removeOnFail: 1000,
  });
}
