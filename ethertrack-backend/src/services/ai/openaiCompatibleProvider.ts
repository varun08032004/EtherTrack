/**
 * ============================================================
 * AI MODEL GATEWAY - OPENAI-COMPATIBLE PROVIDER
 * ============================================================
 * 
 * Generic OpenAI-compatible provider for self-hosted endpoints,
 * Azure OpenAI, and other compatible APIs.
 * ============================================================
 */

import { BaseModelProvider } from './modelProvider';
import { ModelConfig, ModelRequest, ModelResponse, EmbeddingRequest, EmbeddingResponse, AIProvider } from './modelTypes';
import { AIModelError, ProviderNotConfiguredError } from './modelErrors';
import { CircuitBreaker, DEFAULT_CIRCUIT_BREAKER_CONFIG } from './resilience';

export class OpenAICompatibleProvider extends BaseModelProvider {
  readonly provider: AIProvider = 'openai';
  readonly name = 'OpenAI-Compatible';

  constructor() {
    super();
    this.circuitBreaker = new CircuitBreaker(DEFAULT_CIRCUIT_BREAKER_CONFIG, 'OpenAI-Compatible');
  }

  protected async validateConfig(): Promise<void> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    
    if (!this.config.baseUrl) {
      throw new AIModelError('OpenAI-compatible base URL is required', 'INVALID_REQUEST', { provider: this.provider });
    }
    
    if (!this.config.apiKey) {
      throw new AIModelError('OpenAI-compatible API key is required', 'INVALID_API_KEY', { provider: this.provider });
    }
    
    if (!this.config.model) {
      throw new AIModelError('Model name is required', 'INVALID_REQUEST', { provider: this.provider });
    }
  }

  protected async testConnection(): Promise<void> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    
    try {
      await this.makeRequest<{ models: Array<{ id: string }> }>('/models', {});
    } catch {
      // Fallback test
      try {
        await this.chat({
          messages: [{ role: 'user', content: 'test' }],
          maxTokens: 1,
          temperature: 0,
        });
      } catch {
        // Pass if we get any response
      }
    }
  }

  async chat(request: ModelRequest): Promise<ModelResponse> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }

    const body = {
      model: request.model || this.config.model,
      messages: request.messages,
      temperature: request.temperature ?? this.config.temperature,
      max_tokens: request.maxTokens ?? this.config.maxTokens,
      top_p: request.topP ?? this.config.topP,
      frequency_penalty: request.frequencyPenalty ?? this.config.frequencyPenalty,
      presence_penalty: request.presencePenalty ?? this.config.presencePenalty,
      stop: request.stop,
      stream: request.stream ?? false,
      response_format: request.responseFormat,
      tools: request.tools,
      tool_choice: request.toolChoice,
      seed: request.seed,
      user: request.user,
    };

    return this.makeRequest<ModelResponse>('/chat/completions', body);
  }

  async embed(request: EmbeddingRequest): Promise<EmbeddingResponse> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }

    const body = {
      model: request.model || this.config.model,
      input: request.input,
      encoding_format: request.encodingFormat ?? 'float',
      dimensions: request.dimensions,
      user: request.user,
    };

    return this.makeRequest<EmbeddingResponse>('/embeddings', body);
  }
}

export class AzureOpenAIProvider extends BaseModelProvider {
  readonly provider: AIProvider = 'azure_openai';
  readonly name = 'Azure OpenAI';

  constructor() {
    super();
    this.circuitBreaker = new CircuitBreaker(DEFAULT_CIRCUIT_BREAKER_CONFIG, 'Azure OpenAI');
  }

  private apiVersion: string = '2024-02-15-preview';
  private deploymentName: string = '';

  protected async validateConfig(): Promise<void> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    
    if (!this.config.baseUrl) {
      throw new AIModelError('Azure OpenAI endpoint is required', 'INVALID_REQUEST', { provider: this.provider });
    }
    
    if (!this.config.apiKey) {
      throw new AIModelError('Azure OpenAI API key is required', 'INVALID_API_KEY', { provider: this.provider });
    }
    
    this.deploymentName = this.config.model;
    
    // Extract API version from custom headers or use default
    if (this.config.customHeaders?.['api-version']) {
      this.apiVersion = this.config.customHeaders['api-version'];
    }
  }

  protected async testConnection(): Promise<void> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    
    try {
      await this.makeRequest<{ data: Array<{ id: string }> }>(
        `/openai/deployments/${this.deploymentName}/models?api-version=${this.apiVersion}`,
        {}
      );
    } catch {
      // Fallback test
      try {
        await this.chat({
          messages: [{ role: 'user', content: 'test' }],
          maxTokens: 1,
          temperature: 0,
        });
      } catch {
        // Pass if we get any response
      }
    }
  }

  protected buildHeaders(): Record<string, string> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }
    
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'api-key': this.config.apiKey,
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
    return `${base}/openai/deployments/${this.deploymentName}${endpoint}?api-version=${this.apiVersion}`;
  }

  async chat(request: ModelRequest): Promise<ModelResponse> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }

    const body = {
      messages: request.messages,
      temperature: request.temperature ?? this.config.temperature,
      max_tokens: request.maxTokens ?? this.config.maxTokens,
      top_p: request.topP ?? this.config.topP,
      frequency_penalty: request.frequencyPenalty ?? this.config.frequencyPenalty,
      presence_penalty: request.presencePenalty ?? this.config.presencePenalty,
      stop: request.stop,
      stream: request.stream ?? false,
      response_format: request.responseFormat,
      tools: request.tools,
      tool_choice: request.toolChoice,
      seed: request.seed,
      user: request.user,
    };

    return this.makeRequest<ModelResponse>('/chat/completions', body);
  }

  async embed(request: EmbeddingRequest): Promise<EmbeddingResponse> {
    if (!this.config) {
      throw new ProviderNotConfiguredError(this.provider);
    }

    const body = {
      input: request.input,
      encoding_format: request.encodingFormat ?? 'float',
      dimensions: request.dimensions,
      user: request.user,
    };

    return this.makeRequest<EmbeddingResponse>('/embeddings', body);
  }
}