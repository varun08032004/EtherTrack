/**
 * ============================================================
 * AI MODEL GATEWAY - ERROR CLASSES
 * ============================================================
 * 
 * Standardized error handling for AI model operations.
 * ============================================================
 */

import { AIErrorCode } from './modelTypes';

export class AIModelError extends Error {
  public readonly code: AIErrorCode;
  public readonly statusCode?: number;
  public readonly provider?: string;
  public readonly retryable: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    code: AIErrorCode,
    options: {
      statusCode?: number;
      provider?: string;
      retryable?: boolean;
      details?: Record<string, unknown>;
      cause?: Error;
    } = {}
  ) {
    super(message);
    this.name = 'AIModelError';
    this.code = code;
    this.statusCode = options.statusCode;
    this.provider = options.provider;
    this.retryable = options.retryable ?? this.isRetryableByDefault(code);
    this.details = options.details;
    
    if (options.cause) {
      this.cause = options.cause;
    }
  }

  private isRetryableByDefault(code: AIErrorCode): boolean {
    return [
      'RATE_LIMITED',
      'SERVER_ERROR',
      'TIMEOUT',
      'NETWORK_ERROR',
      'QUOTA_EXCEEDED'
    ].includes(code);
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      provider: this.provider,
      retryable: this.retryable,
      details: this.details,
      stack: this.stack,
    };
  }
}

export class ProviderNotConfiguredError extends AIModelError {
  constructor(provider: string) {
    super(
      `AI provider ${provider} is not configured. Set AI_PROVIDER, AI_BASE_URL, and AI_API_KEY environment variables.`,
      'PROVIDER_NOT_CONFIGURED',
      { provider, retryable: false }
    );
    this.name = 'ProviderNotConfiguredError';
  }
}

export class InvalidApiKeyError extends AIModelError {
  constructor(provider: string) {
    super(
      `Invalid API key for provider ${provider}`,
      'INVALID_API_KEY',
      { provider, statusCode: 401, retryable: false }
    );
    this.name = 'InvalidApiKeyError';
  }
}

export class RateLimitedError extends AIModelError {
  public readonly retryAfterMs?: number;

  constructor(provider: string, retryAfterMs?: number) {
    super(
      `Rate limited by provider ${provider}`,
      'RATE_LIMITED',
      { provider, statusCode: 429, retryable: true, details: { retryAfterMs } }
    );
    this.name = 'RateLimitedError';
    this.retryAfterMs = retryAfterMs;
  }
}

export class ModelNotFoundError extends AIModelError {
  constructor(provider: string, model: string) {
    super(
      `Model ${model} not found for provider ${provider}`,
      'MODEL_NOT_FOUND',
      { provider, statusCode: 404, retryable: false, details: { model } }
    );
    this.name = 'ModelNotFoundError';
  }
}

export class ContextLengthExceededError extends AIModelError {
  constructor(provider: string, maxTokens: number, requestedTokens: number) {
    super(
      `Context length exceeded: requested ${requestedTokens} tokens, max ${maxTokens}`,
      'CONTEXT_LENGTH_EXCEEDED',
      { provider, statusCode: 400, retryable: false, details: { maxTokens, requestedTokens } }
    );
    this.name = 'ContextLengthExceededError';
  }
}

export class InvalidRequestError extends AIModelError {
  constructor(message: string, provider: string, details?: Record<string, unknown>) {
    super(message, 'INVALID_REQUEST', { provider, statusCode: 400, retryable: false, details });
    this.name = 'InvalidRequestError';
  }
}

export class ServerError extends AIModelError {
  constructor(provider: string, statusCode: number, message: string) {
    super(`Server error from ${provider}: ${message}`, 'SERVER_ERROR', { provider, statusCode, retryable: true });
    this.name = 'ServerError';
  }
}

export class TimeoutError extends AIModelError {
  constructor(provider: string, timeoutMs: number) {
    super(`Request to ${provider} timed out after ${timeoutMs}ms`, 'TIMEOUT', { provider, retryable: true, details: { timeoutMs } });
    this.name = 'TimeoutError';
  }
}

export class NetworkError extends AIModelError {
  constructor(provider: string, cause: Error) {
    super(`Network error calling ${provider}: ${cause.message}`, 'NETWORK_ERROR', { provider, retryable: true, cause, details: { cause: cause.message } });
    this.name = 'NetworkError';
  }
}

export class ContentFilterError extends AIModelError {
  constructor(provider: string, details?: Record<string, unknown>) {
    super('Content filtered by provider', 'CONTENT_FILTER', { provider, statusCode: 400, retryable: false, details });
    this.name = 'ContentFilterError';
  }
}

export class QuotaExceededError extends AIModelError {
  constructor(provider: string) {
    super(`Quota exceeded for provider ${provider}`, 'QUOTA_EXCEEDED', { provider, statusCode: 429, retryable: true });
    this.name = 'QuotaExceededError';
  }
}

export class ServiceUnavailableError extends AIModelError {
  constructor(provider: string, message: string) {
    super(`Service unavailable from ${provider}: ${message}`, 'SERVICE_UNAVAILABLE', { provider, statusCode: 503, retryable: true, details: { message } });
    this.name = 'ServiceUnavailableError';
  }
}

export class BadGatewayError extends AIModelError {
  constructor(provider: string, message: string) {
    super(`Bad gateway from ${provider}: ${message}`, 'BAD_GATEWAY', { provider, statusCode: 502, retryable: true, details: { message } });
    this.name = 'BadGatewayError';
  }
}

export class GatewayTimeoutError extends AIModelError {
  constructor(provider: string, message: string) {
    super(`Gateway timeout from ${provider}: ${message}`, 'GATEWAY_TIMEOUT', { provider, statusCode: 504, retryable: true, details: { message } });
    this.name = 'GatewayTimeoutError';
  }
}

export function mapHttpErrorToAIError(statusCode: number, provider: string, message: string): AIModelError {
  switch (statusCode) {
    case 401:
      return new InvalidApiKeyError(provider);
    case 404:
      return new ModelNotFoundError(provider, 'unknown');
    case 429:
      return new RateLimitedError(provider);
    case 400:
      if (message.includes('context length') || message.includes('max_tokens') || message.includes('too many tokens')) {
        return new ContextLengthExceededError(provider, 0, 0);
      }
      return new InvalidRequestError(message, provider);
    case 503:
      return new ServiceUnavailableError(provider, message);
    case 502:
      return new BadGatewayError(provider, message);
    case 504:
      return new GatewayTimeoutError(provider, message);
    case 500:
      return new ServerError(provider, statusCode, message);
    default:
      return new AIModelError(message, 'UNKNOWN_ERROR', { provider, statusCode, retryable: statusCode >= 500 });
  }
}

export function isRetryableError(error: unknown): boolean {
  if (error instanceof AIModelError) {
    return error.retryable;
  }
  if (error instanceof Error) {
    // Network errors are typically retryable
    return error.message.includes('network') || 
           error.message.includes('timeout') || 
           error.message.includes('ETIMEDOUT') ||
           error.message.includes('ECONNREFUSED') ||
           error.message.includes('ECONNRESET') ||
           error.message.includes('503') ||
           error.message.includes('502') ||
           error.message.includes('504') ||
           error.message.includes('429');
  }
  return false;
}

export function getRetryDelay(attempt: number, baseDelayMs: number = 1000, maxDelayMs: number = 30000): number {
  const delay = Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
  const jitter = Math.random() * 0.3 * delay;
  return Math.floor(delay + jitter);
}