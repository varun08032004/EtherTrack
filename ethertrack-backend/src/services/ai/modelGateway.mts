/**
 * ============================================================
 * AI MODEL GATEWAY - MAIN ENTRY POINT
 * ============================================================
 * 
 * Production-ready abstraction for AI model inference.
 * The rest of EtherTrack calls AIModelGateway.generate(...)
 * rather than directly calling any provider.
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
  ModelRoutingDecision,
  CostTracking,
  PromptVersion,
  ModelInvocationRecord,
} from './modelTypes';
import { ModelRegistry, modelRegistry } from './modelRegistry';
import { NvidiaProvider } from './nvidiaProvider';
import { OpenAICompatibleProvider, AzureOpenAIProvider } from './openaiCompatibleProvider';
import { MockProvider } from './mockProvider';
import { ProviderNotConfiguredError } from './modelErrors';
import { safeQuery as query } from '../../db/pool';
import { AIResponseCache } from './aiResponseCache';

export interface GatewayConfig {
  autoInitialize?: boolean;
  defaultProvider?: AIProvider;
  healthCheckIntervalMs?: number;
  enableCostTracking?: boolean;
}

export interface GenerationOptions {
  provider?: AIProvider;
  allowFallback?: boolean;
  routingDecision?: string;
  organizationId?: string;
  userId?: string;
  promptVersion?: string;
  schemaVersion?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: { type: 'json_object' | 'text' };
  tools?: ModelRequest['tools'];
  toolChoice?: ModelRequest['toolChoice'];
  seed?: number;
}

export interface GenerationResult {
  content: string;
  parsed?: unknown;
  response: ModelResponse;
  telemetry: ModelTelemetry;
  provider: AIProvider;
}

export class AIModelGateway {
  private registry: ModelRegistry;
  private config: GatewayConfig;
  private initialized = false;
  private costTracking: CostTracking = {
    documentsProcessed: 0,
    recordsProcessed: 0,
    deterministicCount: 0,
    mlCount: 0,
    llmCount: 0,
    humanReviewCount: 0,
    totalTokensUsed: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    estimatedAiCostUsd: 0,
    averageLatencyMs: 0,
    averageTokensPerDocument: 0,
    averageAiCallsPerDocument: 0,
  };
  private promptVersions: Map<string, PromptVersion> = new Map();
  private invocationBuffer: ModelInvocationRecord[] = [];
  private flushInterval: NodeJS.Timeout | null = null;
  private cache: AIResponseCache;
  private classifierVersion = '1.0.0';
  private taxonomyVersion = '1.0.0';
  private extractionVersion = '1.0.0';

  constructor(config: GatewayConfig = {}) {
    this.registry = modelRegistry;
    this.config = {
      autoInitialize: config.autoInitialize ?? true,
      defaultProvider: config.defaultProvider,
      healthCheckIntervalMs: config.healthCheckIntervalMs ?? 60000,
      enableCostTracking: config.enableCostTracking ?? true,
    };
    this.cache = new AIResponseCache({
      enableClassifierCache: true,
      enableExtractionCache: true,
      maxSize: 1000,
      ttlMs: 24 * 60 * 60 * 1000,
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Load providers from environment
    await this.loadProvidersFromEnv();
    
    // Initialize all providers
    await this.registry.initializeAll();
    
    // Load prompt versions from database
    await this.loadPromptVersions();
    
    // Start health checks
    this.registry.startHealthChecks(this.config.healthCheckIntervalMs);
    
    // Start invocation buffer flush
    this.startInvocationFlush();
    
    this.initialized = true;
    console.log('[AIModelGateway] Initialized successfully');
  }

  private async loadProvidersFromEnv(): Promise<void> {
    // Check if mock provider is enabled for testing
    const mockEnabled = process.env.AI_MOCK_PROVIDER === 'true';
    
    if (!mockEnabled) {
      // Load primary provider (NVIDIA Nemotron)
      const primaryProviderType = (process.env.AI_PROVIDER as AIProvider) || 'nvidia';
      const primaryBaseUrl = process.env.AI_BASE_URL;
      const primaryApiKey = process.env.AI_API_KEY;
      const primaryModel = process.env.AI_MODEL || 'nemotron-3-ultra';
      const primaryTimeoutMs = parseInt(process.env.AI_TIMEOUT_MS || '30000', 10);
      const primaryMaxTokens = parseInt(process.env.AI_MAX_TOKENS || '4096', 10);
      const primaryTemperature = parseFloat(process.env.AI_TEMPERATURE || '0.1');

      if (primaryBaseUrl && primaryApiKey) {
        let primaryProvider: InstanceType<typeof NvidiaProvider> | InstanceType<typeof OpenAICompatibleProvider> | InstanceType<typeof AzureOpenAIProvider>;
        
        switch (primaryProviderType) {
          case 'nvidia':
            primaryProvider = new NvidiaProvider();
            break;
          case 'azure_openai':
            primaryProvider = new AzureOpenAIProvider();
            break;
          case 'openai':
          case 'self_hosted':
          case 'custom':
          default:
            primaryProvider = new OpenAICompatibleProvider();
            break;
        }

        const primaryConfig: ModelConfig = {
          provider: primaryProviderType,
          baseUrl: primaryBaseUrl,
          apiKey: primaryApiKey,
          model: primaryModel,
          modelType: 'chat',
          timeoutMs: primaryTimeoutMs,
          maxTokens: primaryMaxTokens,
          temperature: primaryTemperature,
        };

        this.registry.registerProvider(primaryProvider, primaryConfig, {
          priority: 10,
          enabled: true,
          isDefault: true,
        });
        console.log('[AIModelGateway] Registered primary provider:', primaryProviderType);
      } else {
        console.warn('[AIModelGateway] Primary AI provider not configured (AI_BASE_URL/AI_API_KEY missing)');
      }

      // Load secondary provider (OpenAI-compatible) for failover
      const secondaryBaseUrl = process.env.AI_BASE_URL_SECONDARY;
      const secondaryApiKey = process.env.AI_API_KEY_SECONDARY;
      
      if (secondaryBaseUrl && secondaryApiKey) {
        const secondaryProviderType = (process.env.AI_PROVIDER_SECONDARY as AIProvider) || 'openai';
        const secondaryModel = process.env.AI_MODEL_SECONDARY || 'gpt-4o-mini';
        const secondaryTimeoutMs = parseInt(process.env.AI_TIMEOUT_MS_SECONDARY || '30000', 10);
        const secondaryMaxTokens = parseInt(process.env.AI_MAX_TOKENS_SECONDARY || '4096', 10);
        const secondaryTemperature = parseFloat(process.env.AI_TEMPERATURE_SECONDARY || '0.1');

        let secondaryProvider: InstanceType<typeof OpenAICompatibleProvider> | InstanceType<typeof AzureOpenAIProvider>;
        
        switch (secondaryProviderType) {
          case 'azure_openai':
            secondaryProvider = new AzureOpenAIProvider();
            break;
          case 'openai':
          case 'self_hosted':
          case 'custom':
          default:
            secondaryProvider = new OpenAICompatibleProvider();
            break;
        }

        const secondaryConfig: ModelConfig = {
          provider: secondaryProviderType,
          baseUrl: secondaryBaseUrl,
          apiKey: secondaryApiKey,
          model: secondaryModel,
          modelType: 'chat',
          timeoutMs: secondaryTimeoutMs,
          maxTokens: secondaryMaxTokens,
          temperature: secondaryTemperature,
        };

        this.registry.registerProvider(secondaryProvider, secondaryConfig, {
          priority: 5,
          enabled: true,
          isDefault: false,
        });
        console.log('[AIModelGateway] Registered secondary provider:', secondaryProviderType);
      } else {
        console.warn('[AIModelGateway] Secondary AI provider not configured (AI_BASE_URL_SECONDARY/AI_API_KEY_SECONDARY missing) - failover disabled');
      }
    }

    // Register mock provider for testing (only when explicitly enabled)
    if (mockEnabled) {
      const mockProvider = new MockProvider();
      this.registry.registerProvider(mockProvider, {
        provider: 'mock',
        baseUrl: 'mock://localhost',
        apiKey: 'mock-key',
        model: 'mock-model',
        modelType: 'chat',
        timeoutMs: 1000,
        maxTokens: 4096,
        temperature: 0,
      }, {
        priority: 10,
        enabled: true,
        isDefault: true,
      });
      console.log('[AIModelGateway] Registered mock provider for testing (default)');
    }
  }

  private async loadPromptVersions(): Promise<void> {
    try {
      const { rows } = await query(
        `SELECT name, version, system_prompt, user_prompt_template, schema_version, description, created_at, created_by, is_active
         FROM ai_prompt_versions
         WHERE is_active = true`
      );
      
      for (const row of rows) {
        this.promptVersions.set(`${row.name}@${row.version}`, {
          name: row.name,
          version: row.version,
          systemPrompt: row.system_prompt,
          userPromptTemplate: row.user_prompt_template,
          schemaVersion: row.schema_version,
          description: row.description,
          createdAt: row.created_at,
          createdBy: row.created_by,
          isActive: row.is_active,
        });
      }
    } catch (error) {
      console.warn('[AIModelGateway] Could not load prompt versions from database:', error);
    }
  }

  private startInvocationFlush(): void {
    this.flushInterval = setInterval(async () => {
      await this.flushInvocations();
    }, 30000); // Flush every 30 seconds
  }

  async generate(
    messages: ModelRequest['messages'],
    options: GenerationOptions = {}
  ): Promise<GenerationResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const enabledProviders = this.registry.getEnabledProviders();
    if (enabledProviders.length === 0) {
      throw new ProviderNotConfiguredError('none');
    }

    const request: ModelRequest = {
      messages,
      temperature: options.temperature,
      maxTokens: options.maxTokens,
      responseFormat: options.responseFormat,
      tools: options.tools,
      toolChoice: options.toolChoice,
      seed: options.seed,
      metadata: {
        routingDecision: options.routingDecision,
        organizationId: options.organizationId,
        userId: options.userId,
        promptVersion: options.promptVersion,
        schemaVersion: options.schemaVersion,
      },
    };

    // Generate cache key for extraction results
    const documentText = messages.map(m => m.content).join('\n');
    const documentHash = AIResponseCache.computeDocumentHash(documentText);
    const activeProvider = options.provider || this.registry.getDefaultProvider()?.getConfig()?.provider || 'unknown';
    const modelId = enabledProviders[0]?.config?.model || 'unknown';
    const promptVersion = options.promptVersion || 'default';
    const schemaVersion = options.schemaVersion || '1.0.0';
    const extractionVersion = this.extractionVersion;

    // Check extraction cache
    let parsed: unknown = null;
    let cached = false;
    
    if (options.responseFormat?.type === 'json_object') {
      const cachedResult = this.cache.getExtractionResult(
        documentHash,
        activeProvider,
        modelId,
        options.promptVersion || 'default',
        options.schemaVersion || '1.0.0',
        this.extractionVersion
      );
      
      if (cachedResult) {
        parsed = cachedResult;
        cached = true;
      }
    }

    let response: ModelResponse;
    let telemetry: ModelTelemetry;
    let provider: AIProvider;

    if (!cached) {
      const result = await this.registry.chat(request, {
        provider: options.provider,
        allowFallback: options.allowFallback ?? true,
        routingDecision: options.routingDecision,
        organizationId: options.organizationId,
        userId: options.userId,
      });

      response = result.response;
      telemetry = result.telemetry;
      provider = result.provider;

      // Track costs
      if (this.config.enableCostTracking) {
        this.updateCostTracking(telemetry, options.routingDecision);
      }

      // Buffer invocation for persistence
      await this.bufferInvocation({
        ...telemetry,
        id: telemetry.requestId,
        organizationId: options.organizationId || '',
        userId: options.userId || '',
        estimatedCostUsd: 0,
        createdAt: new Date().toISOString(),
      });

      const content = response.choices[0]?.message?.content || '';
      
      if (options.responseFormat?.type === 'json_object') {
        try {
          parsed = extractAndParseJSON(content);
          // Cache the parsed result
          if (parsed) {
            this.cache.setExtractionResult(
              documentHash,
              provider,
              modelId,
              options.promptVersion || 'default',
              options.schemaVersion || '1.0.0',
              this.extractionVersion,
              parsed
            );
          }
        } catch {
          // Leave parsed as null if not valid JSON
        }
      }
    } else {
      // Create mock telemetry for cached result
      telemetry = {
        requestId: crypto.randomUUID(),
        provider: activeProvider,
        model: modelId,
        modelVersion: '',
        promptVersion: options.promptVersion,
        schemaVersion: options.schemaVersion,
        routingDecision: options.routingDecision,
        organizationId: options.organizationId,
        userId: options.userId,
        inputHash: '',
        outputHash: '',
        timestamp: new Date().toISOString(),
        latencyMs: 0,
        inputTokens: 0,
        outputTokens: 0,
        temperature: options.temperature ?? 0,
        status: 'success',
        errorCode: undefined,
        fallbackUsed: false,
        fallbackFrom: undefined,
        estimatedCostUsd: 0,
      };
      provider = activeProvider;
    }

    return { content: messages.map(m => m.content).join('\n'), parsed, response: { 
      id: '', object: '', created: 0, model: '', choices: [], usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } 
    }, telemetry, provider };
  }

  async generateWithPrompt(
    promptName: string,
    promptVersion: string,
    variables: Record<string, string>,
    options: GenerationOptions = {}
  ): Promise<GenerationResult> {
    const promptKey = `${promptName}@${promptVersion}`;
    const prompt = this.promptVersions.get(promptKey);
    
    if (!prompt) {
      throw new Error(`Prompt ${promptKey} not found`);
    }

    const systemPrompt = prompt.systemPrompt;
    const userPrompt = this.renderTemplate(prompt.userPromptTemplate, variables);

    return this.generate(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      {
        ...options,
        promptVersion: promptVersion,
        schemaVersion: prompt.schemaVersion,
      }
    );
  }

  private renderTemplate(template: string, variables: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => variables[key] || match);
  }

  async embed(
    input: string | string[],
    options: { provider?: AIProvider; model?: string } = {}
  ): Promise<{ embeddings: number[][]; usage: { promptTokens: number; totalTokens: number }; provider: AIProvider }> {
    if (!this.initialized) {
      await this.initialize();
    }

    const request: EmbeddingRequest = {
      input,
      model: options.model,
    };

    const { response, provider } = await this.registry.embed(request, { provider: options.provider });

    return {
      embeddings: response.data.map(d => d.embedding),
      usage: {
        promptTokens: response.usage.promptTokens,
        totalTokens: response.usage.totalTokens,
      },
      provider,
    };
  }

  getRoutingDecision(messages: ModelRequest['messages'], metadata?: Record<string, unknown>): ModelRoutingDecision {
    const request: ModelRequest = { messages, metadata };
    return this.registry.getRoutingDecision(request);
  }

  getCostTracking(): CostTracking {
    return { ...this.costTracking };
  }

  resetCostTracking(): void {
    this.costTracking = {
      documentsProcessed: 0,
      recordsProcessed: 0,
      deterministicCount: 0,
      mlCount: 0,
      llmCount: 0,
      humanReviewCount: 0,
      totalTokensUsed: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      estimatedAiCostUsd: 0,
      averageLatencyMs: 0,
      averageTokensPerDocument: 0,
      averageAiCallsPerDocument: 0,
    };
  }

  private updateCostTracking(telemetry: ModelTelemetry, routingDecision?: string): void {
    this.costTracking.totalTokensUsed += telemetry.inputTokens + telemetry.outputTokens;
    this.costTracking.totalInputTokens += telemetry.inputTokens;
    this.costTracking.totalOutputTokens += telemetry.outputTokens;
    
    // Rough cost estimation (adjust based on actual provider pricing)
    const costPer1kTokens = 0.002; // $0.002 per 1k tokens (example)
    this.costTracking.estimatedAiCostUsd += ((telemetry.inputTokens + telemetry.outputTokens) / 1000) * costPer1kTokens;
    
    // Update running average latency
    const totalCalls = this.costTracking.llmCount + this.costTracking.mlCount + 1;
    this.costTracking.averageLatencyMs = 
      (this.costTracking.averageLatencyMs * (totalCalls - 1) + telemetry.latencyMs) / totalCalls;

    // Update route counts
    switch (routingDecision) {
      case 'deterministic':
        this.costTracking.deterministicCount++;
        break;
      case 'ml':
        this.costTracking.mlCount++;
        break;
      case 'llm':
      case 'hybrid':
        this.costTracking.llmCount++;
        break;
      case 'human_review':
        this.costTracking.humanReviewCount++;
        break;
    }
    
    this.costTracking.averageTokensPerDocument = 
      this.costTracking.documentsProcessed > 0 
        ? this.costTracking.totalTokensUsed / this.costTracking.documentsProcessed 
        : 0;
    this.costTracking.averageAiCallsPerDocument = 
      this.costTracking.documentsProcessed > 0 
        ? (this.costTracking.llmCount + this.costTracking.mlCount) / this.costTracking.documentsProcessed 
        : 0;
  }

  private async bufferInvocation(record: ModelInvocationRecord): Promise<void> {
    this.invocationBuffer.push(record);
    
    // Flush if buffer gets large
    if (this.invocationBuffer.length >= 100) {
      await this.flushInvocations();
    }
  }

  private async flushInvocations(): Promise<void> {
    if (this.invocationBuffer.length === 0) return;
    
    const toFlush = [...this.invocationBuffer];
    this.invocationBuffer = [];
    
    try {
      // Batch insert
      const values: string[] = [];
      const params: unknown[] = [];
      let paramIndex = 1;
      
      for (const record of toFlush) {
        values.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3}, $${paramIndex+4}, $${paramIndex+5}, $${paramIndex+6}, $${paramIndex+7}, $${paramIndex+8}, $${paramIndex+9}, $${paramIndex+10}, $${paramIndex+11}, $${paramIndex+12}, $${paramIndex+13}, $${paramIndex+14}, $${paramIndex+15}, $${paramIndex+16}, $${paramIndex+17}, $${paramIndex+18}, $${paramIndex+19}, $${paramIndex+20}, $${paramIndex+21}, $${paramIndex+22})`);
        params.push(
          record.id,
          record.organizationId,
          record.userId,
          record.requestId,
          record.provider,
          record.model,
          record.modelVersion,
          record.promptVersion,
          record.schemaVersion,
          record.routingDecision,
          record.inputHash,
          record.outputHash,
          record.timestamp,
          record.latencyMs,
          record.inputTokens,
          record.outputTokens,
          record.temperature,
          record.status,
          record.errorCode,
          record.fallbackUsed ?? false,
          record.fallbackFrom ?? null,
          record.estimatedCostUsd,
          record.createdAt
        );
        paramIndex += 23;
      }
      
      await query(
        `INSERT INTO ai_model_invocations (
          id, organization_id, user_id, request_id, provider, model, model_version,
          prompt_version, schema_version, routing_decision, input_hash, output_hash,
          timestamp, latency_ms, input_tokens, output_tokens, temperature,
          status, error_code, fallback_used, fallback_from, estimated_cost_usd, created_at
        ) VALUES ${values.join(', ')}`,
        params
      );
    } catch (error) {
      console.error('[AIModelGateway] Failed to flush invocations:', error);
      // Re-add to buffer for retry
      this.invocationBuffer.unshift(...toFlush);
    }
  }

  registerPromptVersion(prompt: PromptVersion): void {
    const key = `${prompt.name}@${prompt.version}`;
    this.promptVersions.set(key, prompt);
  }

  getPromptVersion(name: string, version: string): PromptVersion | undefined {
    return this.promptVersions.get(`${name}@${version}`);
  }

  getActivePromptVersion(name: string): PromptVersion | undefined {
    for (const [key, prompt] of this.promptVersions) {
      if (prompt.name === name && prompt.isActive) {
        return prompt;
      }
    }
    return undefined;
  }

  getHealthStatus() {
    return this.registry.getHealthStatus();
  }

  isHealthy(): boolean {
    const health = this.registry.getHealthStatus();
    return health.some(h => h.status === 'healthy');
  }

  async shutdown(): Promise<void> {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    await this.flushInvocations();
    this.registry.stopHealthChecks();
    this.initialized = false;
  }
}

function extractAndParseJSON(content: string): unknown {
  if (!content || typeof content !== 'string') {
    return null;
  }

  // Try direct JSON parse first
  try {
    return JSON.parse(content);
  } catch {
    // Continue to extraction attempts
  }

  // Try to find JSON object in the content using balanced brace matching
  // This handles cases where there's prose before/after the JSON
  let braceCount = 0;
  let startIdx = -1;
  let inString = false;
  let escapeNext = false;
  
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }
    
    if (inString) continue;
    
    if (char === '{') {
      if (braceCount === 0) startIdx = i;
      braceCount++;
    } else if (char === '}') {
      braceCount--;
      if (braceCount === 0 && startIdx !== -1) {
        const candidateJson = content.substring(startIdx, i + 1);
        try {
          return JSON.parse(candidateJson);
        } catch {
          // Continue searching for next valid JSON object
          startIdx = -1;
        }
      }
    }
  }

  // Try to extract JSON from markdown code fences as fallback
  const codeFenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeFenceMatch) {
    const extracted = codeFenceMatch[1].trim();
    try {
      return JSON.parse(extracted);
    } catch {
      // Continue to next attempt
    }
  }

  // Try to find JSON array in the content using balanced bracket matching
  let bracketCount = 0;
  let arrayStartIdx = -1;
  inString = false;
  escapeNext = false;
  
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }
    
    if (inString) continue;
    
    if (char === '[') {
      if (bracketCount === 0) arrayStartIdx = i;
      bracketCount++;
    } else if (char === ']') {
      bracketCount--;
      if (bracketCount === 0 && arrayStartIdx !== -1) {
        const candidateJson = content.substring(arrayStartIdx, i + 1);
        try {
          return JSON.parse(candidateJson);
        } catch {
          arrayStartIdx = -1;
        }
      }
    }
  }

return null;
}

const aiModelGateway = new AIModelGateway();
export { aiModelGateway };