export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, statusCode = 400, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class InsufficientCreditsError extends AppError {
  constructor(available: number, required: number) {
    super(
      'INSUFFICIENT_CREDITS',
      `Insufficient credits: you have ${available} credits, but ${required} credits are required.`,
      402,
      { available, required }
    );
  }
}

export class ProviderNotConfiguredError extends AppError {
  constructor(provider: string, envVar: string) {
    super(
      'PROVIDER_NOT_CONFIGURED',
      `AI provider "${provider}" is not configured. Set ${envVar} in your environment configuration.`,
      503,
      { provider, envVar }
    );
  }
}

export class ProviderRequestError extends AppError {
  public readonly retryable: boolean;

  constructor(provider: string, message: string, retryable = true, details?: Record<string, unknown>) {
    super('PROVIDER_REQUEST_FAILED', `[${provider}] ${message}`, 502, details);
    this.retryable = retryable;
  }
}

export class ConsentRequiredError extends AppError {
  constructor(message = 'Explicit consent verification is required before using real-person likeness or voice cloning.') {
    super('CONSENT_REQUIRED', message, 422);
  }
}

export class ModerationBlockedError extends AppError {
  constructor(reason: string) {
    super('CONTENT_MODERATION_BLOCKED', `Request blocked by safety policy: ${reason}`, 422, { reason });
  }
}
