import { ProviderRequestError } from '@hartitudeh/shared';

export async function fetchWithRetry(
  provider: string,
  url: string,
  init: RequestInit,
  maxAttempts = 3
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.ok) return response;

      const bodyText = await response.text();
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === maxAttempts) {
        throw new ProviderRequestError(
          provider,
          `HTTP ${response.status}: ${bodyText.slice(0, 500)}`,
          retryable,
          { status: response.status, url }
        );
      }
    } catch (err) {
      lastError = err;
      if (err instanceof ProviderRequestError && !err.retryable) throw err;
      if (attempt === maxAttempts) {
        if (err instanceof ProviderRequestError) throw err;
        throw new ProviderRequestError(
          provider,
          err instanceof Error ? err.message : 'Network error',
          true
        );
      }
    }
    await new Promise((r) => setTimeout(r, 800 * attempt));
  }
  throw lastError;
}

export function extractJsonObject<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}
