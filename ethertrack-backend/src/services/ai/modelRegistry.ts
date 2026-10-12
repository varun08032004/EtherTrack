/**
 * ============================================================
 * AI MODEL GATEWAY - MODEL REGISTRY
 * ============================================================
 * 
 * Central registry for managing multiple AI model providers.
 * Handles provider selection, fallback, and health monitoring.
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
  ModelHealth,
  ModelRoutingDecision,
} from './modelTypes';
import { ModelProvider, BaseModelProvider } from './modelProvider';
import { NvidiaProvider } from './nvidiaProvider';
import { OpenAICompatibleProvider, AzureOpenAIProvider } from './openaiCompatibleProvider';
import { AIModelError, ProviderNotConfiguredError, isRetryableError, getRetryDelay, ServiceUnavailableError, BadGatewayError, GatewayTimeoutError } from './modelErrors';
import { CircuitBreaker, DEFAULT_CIRCUIT_BREAKER_CONFIG, CircuitBreakerState } from './resilience';

interface ProviderAttemptState {
  provider: AIProvider;
  attempt: number;
  lastError: Error | null;
  circuitBreakerState: CircuitBreakerState;
}

interface DocumentProviderState {
  documentId: string;
  primaryState: ProviderAttemptState;
  secondaryState: ProviderAttemptState;
  finalProvider: AIProvider | null;
  stage: 'primary' | 'secondary' | 'completed' | 'failed';
}

export interface RegisteredProvider {
  provider: ModelProvider;
  config: ModelConfig;
  priority: number;
  enabled: boolean;
  health: ModelHealth;
}

export class ModelRegistry {
  private providers: Map<AIProvider, RegisteredProvider> = new Map();
  private defaultProvider: AIProvider | null = null;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private healthCheckIntervalMs: number = 60000; // 1 minute
  private documentStates: Map<string, DocumentProviderState> = new Map();

  registerProvider(
    provider: ModelProvider,
    config: ModelConfig,
    options: { priority?: number; enabled?: boolean; isDefault?: boolean } = {}
  ): void {
    const { priority = 0, enabled = true, isDefault = false } = options;
    
    this.providers.set(config.provider, {
      provider,
      config,
      priority,
      enabled,
      health: {
        provider: config.provider,
        model: config.model,
        status: 'healthy',
        lastCheck: new Date().toISOString(),
        consecutiveFailures: 0,
      },
    });

    if (isDefault || this.defaultProvider === null) {
      this.defaultProvider = config.provider;
    }
  }

  unregisterProvider(providerType: AIProvider): void {
    this.providers.delete(providerType);
    if (this.defaultProvider === providerType) {
      this.defaultProvider = this.getHighestPriorityProvider()?.config.provider ?? null;
    }
  }

  getProvider(providerType: AIProvider): ModelProvider | null {
    const registered = this.providers.get(providerType);
    return registered?.provider ?? null;
  }

  getEnabledProviders(): RegisteredProvider[] {
    return Array.from(this.providers.values())
      .filter(p => p.enabled && p.provider.isConfigured())
      .sort((a, b) => b.priority - a.priority);
  }

  getDefaultProvider(): ModelProvider | null {
    if (!this.defaultProvider) {
      return this.getHighestPriorityProvider()?.provider ?? null;
    }
    const registered = this.providers.get(this.defaultProvider);
    return registered?.provider ?? null;
  }

  private getHighestPriorityProvider(): RegisteredProvider | null {
    const enabled = this.getEnabledProviders();
    return enabled.length > 0 ? enabled[0] : null;
  }

  async initializeAll(): Promise<void> {
    for (const [, registered] of this.providers) {
      if (registered.enabled) {
        try {
          await registered.provider.initialize(registered.config);
          registered.health.status = 'healthy';
          registered.health.lastCheck = new Date().toISOString();
        } catch (error) {
          registered.health.status = 'unavailable';
          registered.health.lastCheck = new Date().toISOString();
          registered.health.error = error instanceof Error ? error.message : 'Unknown error';
          console.warn(`[ModelRegistry] Failed to initialize ${registered.config.provider}:`, error);
        }
      }
    }
  }

  async chat(
    request: ModelRequest,
    options: { 
      provider?: AIProvider; 
      allowFallback?: boolean;
      routingDecision?: string;
      organizationId?: string;
      userId?: string;
      documentId?: string;
    } = {}
  ): Promise<{ response: ModelResponse; telemetry: ModelTelemetry; provider: AIProvider }> {
    const { 
      provider: requestedProvider, 
      allowFallback = true, 
      routingDecision, 
      organizationId, 
      userId,
      documentId 
    } = options;
    
    // Initialize document state if provided
    let docState: DocumentProviderState | undefined;
    if (documentId) {
      docState = this.documentStates.get(documentId);
      if (!docState) {
        docState = {
          documentId,
          primaryState: { provider: 'nvidia', attempt: 0, lastError: null, circuitBreakerState: CircuitBreakerState.CLOSED },
          secondaryState: { provider: 'openai', attempt: 0, lastError: null, circuitBreakerState: CircuitBreakerState.CLOSED },
          finalProvider: null,
          stage: 'primary'
        };
        this.documentStates.set(documentId, docState);
      }
    }

    // Determine provider order: primary first, then secondary
    let providersToTry: RegisteredProvider[];
    
    if (requestedProvider) {
      const registered = this.providers.get(requestedProvider);
      if (!registered || !registered.enabled || !registered.provider.isConfigured()) {
        throw new ProviderNotConfiguredError(requestedProvider);
      }
      providersToTry = [registered];
    } else {
      // Use default provider first, then fallback to other enabled providers
      const defaultProviderType = this.defaultProvider;
      const defaultProvider = defaultProviderType ? this.providers.get(defaultProviderType) : null;
      
      providersToTry = [];
      if (defaultProvider && defaultProvider.enabled && defaultProvider.provider.isConfigured()) {
        providersToTry.push(defaultProvider);
      }
      
      // Add other enabled providers as fallbacks
      for (const [, registered] of this.providers) {
        if (registered.config.provider !== defaultProviderType && registered.enabled && registered.provider.isConfigured()) {
          providersToTry.push(registered);
        }
      }
      
      if (providersToTry.length === 0) {
        throw new ProviderNotConfiguredError('none');
      }
    }

    let lastError: Error | null = null;
    let enrichedRequest: ModelRequest | null = null;
    
    for (let i = 0; i < providersToTry.length; i++) {
      const registered = providersToTry[i];
      const isPrimary = i === 0;
      const attemptState = isPrimary ? docState?.primaryState : docState?.secondaryState;
      const startTime = Date.now();
      
      try {
        enrichedRequest = {
          ...request,
          metadata: {
            ...request.metadata,
            routingDecision,
            organizationId,
            userId,
            promptVersion: request.metadata?.promptVersion,
            schemaVersion: request.metadata?.schemaVersion,
            providerAttempt: isPrimary ? 'primary' : 'secondary',
            providerAttemptNumber: (attemptState?.attempt ?? 0) + 1,
          },
        };
        
        // Check circuit breaker state before attempting
        const circuitBreaker = registered.provider.getCircuitBreaker();
        const cbState = circuitBreaker.getState();
        if (attemptState) {
          attemptState.circuitBreakerState = cbState;
        }
        
        if (cbState === CircuitBreakerState.OPEN) {
          throw new AIModelError(
            `Circuit breaker OPEN for provider ${registered.config.provider}`,
            'CIRCUIT_BREAKER_OPEN',
            { provider: registered.config.provider, retryable: true }
          );
        }
        
        const response = await registered.provider.chat(enrichedRequest);
        const latencyMs = Date.now() - startTime;
        
        // Update health
        registered.health.status = 'healthy';
        registered.health.lastCheck = new Date().toISOString();
        registered.health.latencyMs = latencyMs;
        registered.health.consecutiveFailures = 0;
        
        if (attemptState) {
          attemptState.attempt++;
          attemptState.lastError = null;
        }
        
        if (docState) {
          docState.finalProvider = registered.config.provider;
          docState.stage = 'completed';
        }
        
        const telemetry = registered.provider.createTelemetry(
          enrichedRequest,
          response,
          latencyMs,
          'success',
          undefined,
          i > 0,
          i > 0 ? providersToTry[i - 1].config.provider : undefined
        );
        
        return { response, telemetry, provider: registered.config.provider };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        // Update health
        registered.health.consecutiveFailures++;
        registered.health.lastCheck = new Date().toISOString();
        registered.health.error = lastError.message;
        
        if (registered.health.consecutiveFailures >= 3) {
          registered.health.status = 'degraded';
        }
        if (registered.health.consecutiveFailures >= 5) {
          registered.health.status = 'unavailable';
        }
        
        if (attemptState) {
          attemptState.attempt++;
          attemptState.lastError = lastError;
        }
        
        // Determine if error is retryable provider failure (only failover for these)
        const isProviderFailure = this.isProviderAvailabilityError(lastError);
        const isModelError = this.isModelOrPipelineError(lastError);
        
        // If model/pipeline error, NO failover - throw immediately
        if (isModelError) {
          const latencyMs = Date.now() - startTime;
          const telemetry = registered.provider.createTelemetry(
            enrichedRequest!,
            { id: '', object: '', created: 0, model: '', choices: [], usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } },
            latencyMs,
            'error',
            lastError instanceof AIModelError ? lastError.code : 'MODEL_PIPELINE_ERROR',
            i > 0,
            i > 0 ? providersToTry[i - 1].config.provider : undefined
          );
          
          if (docState) {
            docState.stage = 'failed';
          }
          throw error;
        }
        
        // If provider failure but no fallback allowed or last provider, throw
        if (!isProviderFailure || !allowFallback || i === providersToTry.length - 1) {
          const latencyMs = Date.now() - startTime;
          const telemetry = registered.provider.createTelemetry(
            enrichedRequest!,
            { id: '', object: '', created: 0, model: '', choices: [], usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } },
            latencyMs,
            'error',
            lastError instanceof AIModelError ? lastError.code : 'UNKNOWN_ERROR',
            i > 0,
            i > 0 ? providersToTry[i - 1].config.provider : undefined
          );
          
          if (docState) {
            docState.stage = 'failed';
          }
          throw error;
        }
        
        // Provider failure with fallback available - wait and try next provider
        if (attemptState) {
          attemptState.circuitBreakerState = circuitBreaker.getState();
        }
        
        // Wait before trying next provider (bounded exponential backoff with jitter)
        const delay = getRetryDelay(attemptState?.attempt ?? i);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    
    if (docState) {
      docState.stage = 'failed';
    }
    
    throw lastError;
  }

  private isProviderAvailabilityError(error: Error): boolean {
    // Only failover for transient provider infrastructure failures
    const retryableCodes = new Set([
      'SERVICE_UNAVAILABLE',    // 503
      'RATE_LIMITED',           // 429
      'SERVER_ERROR',           // 500
      'BAD_GATEWAY',            // 502
      'GATEWAY_TIMEOUT',        // 504
      'TIMEOUT',
      'NETWORK_ERROR',
      'ECONNRESET',
      'ECONNREFUSED',
      'ETIMEDOUT',
    ]);
    
    if (error instanceof AIModelError) {
      return retryableCodes.has(error.code);
    }
    
    // Check for network/connection errors in message
    const message = error.message.toLowerCase();
    return message.includes('503') ||
           message.includes('502') ||
           message.includes('504') ||
           message.includes('429') ||
           message.includes('timeout') ||
           message.includes('econnreset') ||
           message.includes('econnrefused') ||
           message.includes('etimedout') ||
           message.includes('network');
  }

  private isModelOrPipelineError(error: Error): boolean {
    // These are model/pipeline errors - NO failover
    const modelErrorCodes = new Set([
      'MODEL_MALFORMED_OUTPUT',
      'MODEL_SCHEMA_ERROR',
      'MODEL_SEMANTIC_ERROR',
      'INVALID_REQUEST',
      'CONTEXT_LENGTH_EXCEEDED',
      'MODEL_NOT_FOUND',
      'INVALID_API_KEY',
      'CONTENT_FILTER',
      'QUOTA_EXCEEDED',
      'CIRCUIT_BREAKER_OPEN',
      'PROVIDER_NOT_CONFIGURED',
    ]);
    
    if (error instanceof AIModelError) {
      return modelErrorCodes.has(error.code);
    }
    
    // Check for parsing/validation errors in message
    const message = error.message.toLowerCase();
    return message.includes('json') ||
           message.includes('parse') ||
           message.includes('schema') ||
           message.includes('validation') ||
           message.includes('hallucination') ||
           message.includes('evidence') ||
           message.includes('malformed') ||
           message.includes('unexpected');
  }

  async embed(
    request: EmbeddingRequest,
    options: { provider?: AIProvider } = {}
  ): Promise<{ response: EmbeddingResponse; provider: AIProvider }> {
    const { provider: requestedProvider } = options;
    
    let provider: ModelProvider | null;
    
    if (requestedProvider) {
      const registered = this.providers.get(requestedProvider);
      if (!registered || !registered.enabled || !registered.provider.isConfigured()) {
        throw new ProviderNotConfiguredError(requestedProvider);
      }
      provider = registered.provider;
    } else {
      provider = this.getDefaultProvider();
    }
    
    if (!provider) {
      throw new ProviderNotConfiguredError('none');
    }
    
    const response = await provider.embed(request);
    return { response, provider: provider instanceof BaseModelProvider ? provider.getConfig()?.provider ?? 'unknown' : 'unknown' };
  }

  async healthCheckAll(): Promise<ModelHealth[]> {
    const results: ModelHealth[] = [];
    
    for (const [, registered] of this.providers) {
      if (registered.enabled) {
        const health = await registered.provider.healthCheck();
        registered.health = {
          ...registered.health,
          ...health,
          lastCheck: new Date().toISOString(),
        };
        results.push(registered.health);
      }
    }
    
    return results;
  }

  startHealthChecks(intervalMs?: number): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    
    if (intervalMs) {
      this.healthCheckIntervalMs = intervalMs;
    }
    
    this.healthCheckInterval = setInterval(async () => {
      await this.healthCheckAll();
    }, this.healthCheckIntervalMs);
  }

  stopHealthChecks(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }

  getHealthStatus(): ModelHealth[] {
    return Array.from(this.providers.values()).map(p => p.health);
  }

  setProviderEnabled(providerType: AIProvider, enabled: boolean): void {
    const registered = this.providers.get(providerType);
    if (registered) {
      registered.enabled = enabled;
    }
  }

  setDefaultProvider(providerType: AIProvider): void {
    const registered = this.providers.get(providerType);
    if (registered && registered.enabled) {
      this.defaultProvider = providerType;
    }
  }

  getRoutingDecision(request: ModelRequest): ModelRoutingDecision {
    // Simple routing logic - can be extended
    const enabledProviders = this.getEnabledProviders();
    
    if (enabledProviders.length === 0) {
      return {
        route: 'human_review',
        reason: 'No AI providers configured',
      };
    }
    
    // Check if request has simple structured data that can be handled deterministically
    const hasSimpleData = request.metadata?.dataType === 'structured' || 
                          request.metadata?.confidence !== undefined && request.metadata.confidence > 0.9;
    
    if (hasSimpleData) {
      return {
        route: 'deterministic',
        reason: 'High confidence structured data - deterministic processing sufficient',
        deterministicConfidence: request.metadata?.confidence,
      };
    }
    
    // Check if ML model is available and suitable
    const hasMLProvider = enabledProviders.some(p => 
      p.config.provider === 'self_hosted' || p.config.customHeaders?.['x-ml-enabled'] === 'true'
    );
    
    if (hasMLProvider) {
      return {
        route: 'ml',
        reason: 'ML model available for classification',
        mlConfidence: 0.85,
      };
    }
    
    // Default to LLM
    return {
      route: 'llm',
      reason: 'Using LLM for complex extraction',
      estimatedCost: 0.002,
      estimatedLatencyMs: 2000,
    };
  }
}

export const modelRegistry = new ModelRegistry();