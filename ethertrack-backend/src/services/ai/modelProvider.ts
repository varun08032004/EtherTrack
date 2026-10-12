/**
 * ============================================================
 * AI MODEL GATEWAY - PROVIDER ABSTRACTION
 * ============================================================
 * 
 * Base provider interface and implementations for different AI providers.
 * Supports NVIDIA Nemotron, OpenAI-compatible, and self-hosted endpoints.
 * ============================================================
 */

import {
  AIProvider,
  ModelConfig,
  ModelRequest,
  ModelResponse,
  EmbeddingRequest,
  EmbeddingResponse,
  ModelTelemetry,
} from './modelTypes';
import { createHash, randomUUID } from 'crypto';
import {
  AIModelError,
  ProviderNotConfiguredError,
  mapHttpErrorToAIError,
  isRetryableError,
  getRetryDelay,
} from './modelErrors';
import { 
  withRetry, 
  CircuitBreaker, 
  DEFAULT_RETRY_POLICY,
  FIVE03_RETRY_POLICY,
  DEFAULT_CIRCUIT_BREAKER_CONFIG,
  RequestTelemetry,
  RequestTelemetryCollector,
} from './resilience';

export interface ModelProvider {
  readonly provider: AIProvider;
  readonly name: string;
  
  initialize(config: ModelConfig): Promise<void>;
  isConfigured(): boolean;
  getConfig(): ModelConfig | null;
  
  chat(request: ModelRequest): Promise<ModelResponse>;
  embed(request: EmbeddingRequest): Promise<EmbeddingResponse>;
  
  healthCheck(): Promise<{ healthy: boolean; latencyMs?: number; error?: string }>;
  getModelInfo(): Promise<{ model: string; version?: string; capabilities: string[] }>;
}

export abstract class BaseModelProvider implements ModelProvider {
  protected config: ModelConfig | null = null;
  protected initialized = false;
  protected circuitBreaker: CircuitBreaker;
  protected telemetryCollector: RequestTelemetryCollector;
  private requestCache: Map<string, Promise<any>> = new Map();

  abstract readonly provider: AIProvider;
  abstract readonly name: string;

  constructor() {
    this.circuitBreaker = new CircuitBreaker(DEFAULT_CIRCUIT_BREAKER_CONFIG, this.constructor.name);
    this.telemetryCollector = new RequestTelemetryCollector();
  }

  async initialize(config: ModelConfig): Promise<void> {
    this.config = { ...config };
    await this.validateConfig();
    await this.testConnection();
    this.initialized = true;
  }

  protected abstract validateConfig(): Promise<void>;
  protected abstract testConnection(): Promise<void>;

  isConfigured(): boolean {
    return this.initialized && this.config !== null;
  }

  getConfig(): ModelConfig | null {
    return this.config;
  }

  abstract chat(request: ModelRequest): Promise<ModelResponse>;
  abstract embed(request: EmbeddingRequest): Promise<EmbeddingResponse>;

  getCircuitBreaker(): CircuitBreaker {
    return this.circuitBreaker;
  }

  getTelemetryCollector(): RequestTelemetryCollector {
    return this.telemetryCollector;
  }

  getCircuitBreakerState(): string {
    return this.circuitBreaker.getState();
  }

  async healthCheck(): Promise<{ healthy: boolean; latencyMs?: number; error?: string }> {
    if (!this.isConfigured()) {
      return { healthy: false, error: 'Provider not configured' };
    }
    
    try {
      const start = Date.now();
      await this.chat({
        messages: [{ role: 'user', content: 'ping' }],
        maxTokens: 5,
        temperature: 0,
      });
      return { healthy: true, latencyMs: Date.now() - start };
    } catch (error) {
      return { healthy: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  async getModelInfo(): Promise<{ model: string; version?: string; capabilities: string[] }> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    return {
      model: this.config.model,
      capabilities: ['chat', 'embedding'],
    };
  }

  protected buildHeaders(): Record<string, string> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.config.apiKey}`,
    };
    
    if (this.config.customHeaders) {
      Object.assign(headers, this.config.customHeaders);
    }
    
    return headers;
  }

  protected buildUrl(endpoint: string): string {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    const base = this.config.baseUrl.replace(/\/$/, '');
    return `${base}${endpoint}`;
  }

  protected async makeRequest<T>(
    endpoint: string,
    body: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<T> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }

    const url = this.buildUrl(endpoint);
    const timeoutMs = this.config.timeoutMs;
    const requestId = randomUUID();
    const startTime = Date.now();

    // DISABLED: Request deduplication cache causing incorrect cache hits during benchmarking
    // const cacheKey = this.getCacheKey(endpoint, body);
    // if (this.requestCache.has(cacheKey)) {
    //   console.log(`[${this.name}] Cache hit for request`);
    //   return this.requestCache.get(cacheKey)!;
    // }

    const promise = withRetry(
      async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        
        if (signal) {
          signal.addEventListener('abort', () => controller.abort());
        }

        const response = await fetch(url, {
          method: 'POST',
          headers: this.buildHeaders(),
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorBody = await response.text().catch(() => '');
          throw mapHttpErrorToAIError(response.status, this.provider, errorBody || response.statusText);
        }

        return await response.json() as T;
      },
      {
        policy: DEFAULT_RETRY_POLICY,
        circuitBreaker: this.circuitBreaker,
        onRetry: (context) => {
          console.warn(`[${this.name}] Retry attempt ${context.attempt}/${DEFAULT_RETRY_POLICY.maxAttempts} after ${context.totalDelayMs}ms total delay: ${context.lastError.message}`);
        },
      }
    ).catch(async (error: Error) => {
      // If the error is a 503, try with more aggressive 503-specific policy
      if (error.message.includes('503') || error.message.includes('SERVICE_UNAVAILABLE') || error.message.includes('Service temporarily overloaded')) {
        console.warn(`[${this.name}] Detected 503 error, applying aggressive 503 retry policy`);
        return withRetry(
          async () => {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
            
            if (signal) {
              signal.addEventListener('abort', () => controller.abort());
            }

            const response = await fetch(url, {
              method: 'POST',
              headers: this.buildHeaders(),
              body: JSON.stringify(body),
              signal: controller.signal,
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
              const errorBody = await response.text().catch(() => '');
              throw mapHttpErrorToAIError(response.status, this.provider, errorBody || response.statusText);
            }

            return await response.json() as T;
          },
          {
            policy: FIVE03_RETRY_POLICY,
            circuitBreaker: this.circuitBreaker,
            onRetry: (context) => {
              console.warn(`[${this.name}] 503 Retry attempt ${context.attempt}/${FIVE03_RETRY_POLICY.maxAttempts} after ${context.totalDelayMs}ms total delay: ${context.lastError.message}`);
            },
          }
        );
      }
      throw error;
    });
    
    // Cache disabled for benchmarking
    // const cachedPromise = promise.then(
    //   (result) => {
    //     this.requestCache.delete(cacheKey);
    //     return result;
    //   },
    //   (error) => {
    //     this.requestCache.delete(cacheKey);
    //     throw error;
    //   }
    // );
    
    // this.requestCache.set(cacheKey, cachedPromise);
    return promise;
  }

  private getCacheKey(endpoint: string, body: Record<string, unknown>): string {
    const bodyHash = createHash('sha256').update(JSON.stringify(body)).digest('hex').substring(0, 32);
    return `${this.provider}:${endpoint}:${bodyHash}`;
  }

  protected createTelemetry(
    request: ModelRequest,
    response: ModelResponse,
    latencyMs: number,
    status: 'success' | 'error' | 'fallback',
    errorCode?: string,
    fallbackUsed = false,
    fallbackFrom?: AIProvider
  ): ModelTelemetry {
    const inputHash = createHash('sha256').update(JSON.stringify(request.messages)).digest('hex').substring(0, 16);
    const outputHash = createHash('sha256').update(JSON.stringify(response.choices)).digest('hex').substring(0, 16);
    
    // Handle missing usage data (some providers don't return token counts or use different field names)
    const usage = response.usage || { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    const inputTokens = usage.promptTokens ?? usage.prompt_tokens ?? 0;
    const outputTokens = usage.completionTokens ?? usage.completion_tokens ?? 0;
    
    return {
      requestId: randomUUID(),
      provider: this.provider,
      model: this.config?.model || 'unknown',
      promptVersion: request.metadata?.promptVersion as string,
      schemaVersion: request.metadata?.schemaVersion as string,
      routingDecision: request.metadata?.routingDecision as string,
      organizationId: request.metadata?.organizationId as string,
      userId: request.metadata?.userId as string,
      inputHash,
      outputHash,
      timestamp: new Date().toISOString(),
      latencyMs,
      inputTokens,
      outputTokens,
      temperature: request.temperature ?? this.config?.temperature ?? 0,
      status,
      errorCode: errorCode as any,
      fallbackUsed,
      fallbackFrom,
    };
  }
}