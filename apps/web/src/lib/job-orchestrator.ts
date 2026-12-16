import { after } from 'next/server';
import {
  CreditLedgerService,
  createGenerationJob,
  updateGenerationJobStatus,
} from '@hartitudeh/db';
import { processGenerationJob } from '@hartitudeh/media';
import {
  AppError,
  ProviderNotConfiguredError,
  assertSafeCreativeInput,
  calculateCreditCost,
  type JobType,
  type VideoResolution,
} from '@hartitudeh/shared';
import { enqueueGenerationJob, enqueueRenderJob } from './queue.ts';

function assertProviderConfigured(providerSlug?: string | null, modelSlug?: string) {
  if (!providerSlug) return;
  if (
    modelSlug === 'hartitudeh-free-studio' ||
    modelSlug === 'free-flux' ||
    providerSlug === 'free_neural'
  ) {
    return;
  }
  const envMap: Record<string, string> = {
    fal: 'FAL_API_KEY',
    runway: 'RUNWAY_API_KEY',
    elevenlabs: 'ELEVENLABS_API_KEY',
    heygen: 'HEYGEN_API_KEY',
    d_id: 'DID_API_KEY',
    openai: 'OPENAI_API_KEY',
    gemini: 'GEMINI_API_KEY',
  };
  const envVar = envMap[providerSlug];
  if (envVar && !process.env[envVar]) {
    throw new ProviderNotConfiguredError(providerSlug, envVar);
  }
}

export async function dispatchPaidGenerationJob(params: {
  userId: string;
  projectId?: string | null;
  sceneId?: string | null;
  jobType: JobType;
  providerSlug?: string | null;
  modelSlug?: string;
  durationSeconds?: number;
  resolution?: VideoResolution;
  sceneCount?: number;
  characterCount?: number;
  moderationText?: string;
  inputPayload: Record<string, unknown>;
}) {
  if (params.moderationText) {
    assertSafeCreativeInput(params.moderationText);
  }

  assertProviderConfigured(params.providerSlug, params.modelSlug);

  const isFreeMode = process.env.NEXT_PUBLIC_FREE_MODE !== 'false';
  const isUnlimited = isFreeMode || (await CreditLedgerService.isUnlimitedAdmin(params.userId));
  const pricing = calculateCreditCost({
    jobType: params.jobType,
    modelSlug: params.modelSlug,
    durationSeconds: params.durationSeconds,
    resolution: params.resolution,
    sceneCount: params.sceneCount,
    characterCount: params.characterCount,
  });
  const creditsToReserve = isUnlimited ? 0 : pricing.estimatedCredits;

  const job = await createGenerationJob({
    userId: userIdOrThrow(params.userId),
    projectId: params.projectId ?? null,
    sceneId: params.sceneId ?? null,
    jobType: params.jobType,
    providerSlug: params.providerSlug ?? null,
    modelSlug: params.modelSlug ?? null,
    inputPayload: params.inputPayload,
    reservedCredits: creditsToReserve,
  });

  if (!isUnlimited) {
    await CreditLedgerService.reserveCredits({
      userId: params.userId,
      amount: creditsToReserve,
      idempotencyKey: `reserve:${job.id}`,
      referenceType: 'generation_job',
      referenceId: job.id,
      description: `Reserved ${creditsToReserve} credits for ${params.jobType.replace(/_/g, ' ')}`,
    });
  }

  const queuePayload = {
    generationJobId: job.id,
    userId: params.userId,
    projectId: params.projectId ?? null,
    sceneId: params.sceneId ?? null,
    jobType: params.jobType,
    modelSlug: params.modelSlug,
    input: params.inputPayload,
    reservedCredits: creditsToReserve,
  };

  const isServerlessWithoutRedis = Boolean(process.env.VERCEL && !process.env.REDIS_URL);
  if (isServerlessWithoutRedis) {
    const runJob = () =>
      processGenerationJob(queuePayload).catch((err) => {
        console.error('[in-process-job-error]', err);
      });
    try {
      after(runJob);
    } catch {
      void runJob();
    }
    return { job, pricing };
  }

  try {
    if (params.jobType === 'render_export' && params.projectId) {
      await enqueueRenderJob({
        ...queuePayload,
        projectId: params.projectId,
        jobType: 'render_export',
      });
    } else {
      await enqueueGenerationJob(queuePayload);
    }
  } catch (queueErr) {
    const isLocalRedis =
      !process.env.REDIS_URL ||
      process.env.REDIS_URL.includes('localhost') ||
      process.env.REDIS_URL.includes('127.0.0.1');
    const allowInProcessFallback =
      process.env.DISABLE_IN_PROCESS_JOB_FALLBACK !== 'true' && isLocalRedis;

    // When local Redis isn't running, keep serverless handler alive via Next.js after() to finish processing
    if (allowInProcessFallback) {
      console.warn('[job-orchestrator] Redis unavailable; running job via Next.js after() / in-process.');
      const runJob = () =>
        processGenerationJob(queuePayload).catch((err) => {
          console.error('[in-process-job-error]', err);
        });
      try {
        after(runJob);
      } catch {
        void runJob();
      }
      return { job, pricing };
    }

    await CreditLedgerService.refundReservedCredits({
      userId: params.userId,
      reservedCredits: creditsToReserve,
      idempotencyKey: `refund:enqueue_fail:${job.id}`,
      referenceType: 'generation_job',
      referenceId: job.id,
      reason: 'Queue unavailable; reserved credits automatically refunded.',
    });
    await updateGenerationJobStatus({
      jobId: job.id,
      status: 'failed',
      errorCode: 'QUEUE_UNAVAILABLE',
      errorMessage:
        queueErr instanceof Error
          ? `Background queue error: ${queueErr.message}`
          : 'Failed to enqueue generation job.',
    });
    throw new AppError(
      'QUEUE_UNAVAILABLE',
      'Redis background queue is not reachable. Start Redis (check REDIS_URL in .env) and run the worker (`npm run dev:worker`). Reserved credits were refunded.',
      503
    );
  }

  return { job, pricing };
}

function userIdOrThrow(id: string): string {
  if (!id) throw new AppError('UNAUTHORIZED', 'Missing userId', 401);
  return id;
}
