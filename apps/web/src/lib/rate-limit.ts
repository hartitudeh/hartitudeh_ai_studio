import { AppError } from '@hartitudeh/shared';

interface WindowEntry {
  count: number;
  resetAt: number;
}

const memoryWindows = new Map<string, WindowEntry>();

/**
 * Sliding/fixed-window rate limiter for API routes (SRS Section 12.4).
 */
export function enforceRateLimit(key: string, maxRequests = 30, windowMs = 60_000): void {
  const now = Date.now();
  const existing = memoryWindows.get(key);
  if (!existing || existing.resetAt <= now) {
    memoryWindows.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (existing.count >= maxRequests) {
    throw new AppError(
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please wait a moment and try again.',
      429,
      { retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000) }
    );
  }
  existing.count += 1;
}
