/**
 * ============================================================
 * AI NETWORK RESILIENCE UTILITIES
 * ============================================================
 * 
 * Provides retry logic, circuit breaker, and concurrency control
 * for AI model API calls.
 * ============================================================
 */

import { getRetryDelay } from './modelErrors';

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  retryableStatusCodes: Set<number>;
  retryableErrorCodes: Set<string>;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 5,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  retryableStatusCodes: new Set([408, 429, 500, 502, 503, 504]),
  retryableErrorCodes: new Set([
    'TIMEOUT',
    'NETWORK_ERROR',
    'SERVER_ERROR',
    'RATE_LIMITED',
    'QUOTA_EXCEEDED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'EAI_AGAIN',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_HEADERS_TIMEOUT',
    'UND_ERR_CONNECT_RESET',
    'ETIMEDOUT',
    'ECONNREFUSED',
  ]),
};

export const FIVE03_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 5,
  baseDelayMs: 2000,
  maxDelayMs: 30000,
  retryableStatusCodes: new Set([503]),
  retryableErrorCodes: new Set([
    'SERVICE_UNAVAILABLE',
    '503',
  ]),
};

export interface RetryContext {
  attempt: number;
  lastError: Error;
  totalDelayMs: number;
}

export interface CircuitBreakerConfig {
  failureThreshold: number;
  successThreshold: number;
  timeoutMs: number;
  halfOpenMaxRequests: number;
}

export const DEFAULT_CIRCUIT_BREAKER_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 20,
  successThreshold: 3,
  timeoutMs: 60000,
  halfOpenMaxRequests: 5,
};

export enum CircuitBreakerState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export class CircuitBreaker {
  private state: CircuitBreakerState = CircuitBreakerState.CLOSED;
  private failures = 0;
  private successes = 0;
  private lastFailureTime = 0;
  private halfOpenRequests = 0;

  constructor(
    private config: CircuitBreakerConfig = DEFAULT_CIRCUIT_BREAKER_CONFIG,
    private name: string = 'default'
  ) {}

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === CircuitBreakerState.OPEN) {
      if (Date.now() - this.lastFailureTime >= this.config.timeoutMs) {
        this.transitionToHalfOpen();
      } else {
        throw new Error(`Circuit breaker ${this.name} is OPEN`);
      }
    }

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      if (this.halfOpenRequests >= this.config.halfOpenMaxRequests) {
        throw new Error(`Circuit breaker ${this.name} HALF_OPEN limit reached`);
      }
      this.halfOpenRequests++;
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure(error as Error);
      throw error;
    }
  }

  private onSuccess(): void {
    this.failures = 0;
    
    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.successes++;
      if (this.successes >= this.config.successThreshold) {
        this.transitionToClosed();
      }
    }
  }

  private onFailure(error: Error): void {
    this.failures++;
    this.lastFailureTime = Date.now();
    this.successes = 0;

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.transitionToOpen();
    } else if (this.state === CircuitBreakerState.CLOSED && this.failures >= this.config.failureThreshold) {
      this.transitionToOpen();
    }
  }

  private transitionToOpen(): void {
    this.state = CircuitBreakerState.OPEN;
    this.successes = 0;
    console.warn(`[CircuitBreaker] ${this.name} transitioned to OPEN`);
  }

  private transitionToHalfOpen(): void {
    this.state = CircuitBreakerState.HALF_OPEN;
    this.halfOpenRequests = 0;
    this.successes = 0;
    console.info(`[CircuitBreaker] ${this.name} transitioned to HALF_OPEN`);
  }

  private transitionToClosed(): void {
    this.state = CircuitBreakerState.CLOSED;
    this.failures = 0;
    this.successes = 0;
    console.info(`[CircuitBreaker] ${this.name} transitioned to CLOSED`);
  }

  getState(): CircuitBreakerState {
    return this.state;
  }

  getStats() {
    return {
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      lastFailureTime: this.lastFailureTime,
    };
  }

  reset(): void {
    this.state = CircuitBreakerState.CLOSED;
    this.failures = 0;
    this.successes = 0;
    this.lastFailureTime = 0;
    this.halfOpenRequests = 0;
  }
}

export interface ConcurrencyLimiterConfig {
  maxConcurrency: number;
  queueTimeoutMs: number;
}

export class ConcurrencyLimiter {
  private running = 0;
  private queue: Array<() => void> = [];

  constructor(
    private config: ConcurrencyLimiterConfig = { maxConcurrency: 3, queueTimeoutMs: 300000 }
  ) {}

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const execute = async () => {
        this.running++;
        try {
          const result = await operation();
          resolve(result);
        } catch (error) {
          reject(error);
        } finally {
          this.running--;
          this.processQueue();
        }
      };

      if (this.running < this.config.maxConcurrency) {
        execute();
      } else {
        const timeoutId = setTimeout(() => {
          const index = this.queue.indexOf(execute);
          if (index !== -1) {
            this.queue.splice(index, 1);
            reject(new Error('Queue timeout'));
          }
        }, this.config.queueTimeoutMs);
        
        this.queue.push(() => {
          clearTimeout(timeoutId);
          execute();
        });
      }
    });
  }

  private processQueue(): void {
    if (this.queue.length > 0 && this.running < this.config.maxConcurrency) {
      const next = this.queue.shift();
      if (next) next();
    }
  }

  getStats() {
    return {
      running: this.running,
      queued: this.queue.length,
      maxConcurrency: this.config.maxConcurrency,
    };
  }
}

export interface RetryOptions {
  policy?: Partial<RetryPolicy>;
  circuitBreaker?: CircuitBreaker;
  onRetry?: (context: RetryContext) => void;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const policy = { ...DEFAULT_RETRY_POLICY, ...options.policy };
  const circuitBreaker = options.circuitBreaker;
  let totalDelay = 0;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < policy.maxAttempts; attempt++) {
    try {
      if (circuitBreaker) {
        return await circuitBreaker.execute(operation);
      }
      return await operation();
    } catch (error) {
      const err = error as Error;
      lastError = err;

      const isLastAttempt = attempt === policy.maxAttempts - 1;
      const isRetryable = isErrorRetryable(err, policy);

      if (isLastAttempt || !isRetryable) {
        throw err;
      }

      const delay = getRetryDelay(attempt, policy.baseDelayMs, policy.maxDelayMs);
      totalDelay += delay;

      const context: RetryContext = {
        attempt: attempt + 1,
        lastError: err,
        totalDelayMs: totalDelay,
      };

      console.warn(
        `[Retry] Attempt ${attempt + 1}/${policy.maxAttempts} failed: ${err.message}. ` +
        `Retrying in ${delay}ms (total delay: ${totalDelay}ms)`
      );

      if (options.onRetry) {
        options.onRetry(context);
      }

      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError!;
}

function isErrorRetryable(error: Error, policy: RetryPolicy): boolean {
  // Check if it's an AIModelError with retryable flag
  if ('retryable' in error && typeof (error as any).retryable === 'boolean') {
    return (error as any).retryable;
  }

  // Check error message for known retryable patterns
  const message = error.message.toLowerCase();
  
  for (const code of policy.retryableErrorCodes) {
    if (message.includes(code.toLowerCase())) {
      return true;
    }
  }

  // Check for network-related errors
  if (
    message.includes('timeout') ||
    message.includes('connection') ||
    message.includes('network') ||
    message.includes('econnreset') ||
    message.includes('etimedout') ||
    message.includes('enotfound') ||
    message.includes('econnrefused')
  ) {
    return true;
  }

  // Check for HTTP status codes in error message
  for (const statusCode of policy.retryableStatusCodes) {
    if (message.includes(statusCode.toString())) {
      return true;
    }
  }

  return false;
}

export interface RequestTelemetry {
  requestId: string;
  documentId: string;
  attempt: number;
  startTime: number;
  endTime?: number;
  durationMs?: number;
  success: boolean;
  error?: {
    message: string;
    code?: string;
    retryable: boolean;
  };
  retryCount: number;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
}

export class RequestTelemetryCollector {
  private records: RequestTelemetry[] = [];

  record(record: RequestTelemetry): void {
    this.records.push(record);
  }

  getRecords(): RequestTelemetry[] {
    return [...this.records];
  }

  getStats() {
    const total = this.records.length;
    const successful = this.records.filter(r => r.success).length;
    const failed = total - successful;
    const retried = this.records.filter(r => r.retryCount > 0).length;
    const networkFailures = this.records.filter(r => 
      !r.success && r.error?.retryable
    ).length;

    return {
      totalRequests: total,
      successfulRequests: successful,
      failedRequests: failed,
      successRate: total > 0 ? successful / total : 0,
      retriedRequests: retried,
      retryRate: total > 0 ? retried / total : 0,
      networkFailures,
      firstAttemptSuccessRate: total > 0 
        ? this.records.filter(r => r.success && r.attempt === 1).length / total 
        : 0,
    };
  }

  getRecordsByDocumentId(documentId: string): RequestTelemetry[] {
    return this.records.filter(r => r.documentId === documentId);
  }

  clear(): void {
    this.records = [];
  }
}

export const globalTelemetryCollector = new RequestTelemetryCollector();