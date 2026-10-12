/**
 * ============================================================
 * AI MODEL GATEWAY - CANONICAL CONTRACTS
 * ============================================================
 * 
 * Provider-independent interfaces for AI model inference.
 * Supports NVIDIA Nemotron, OpenAI-compatible, and self-hosted endpoints.
 * ============================================================
 */

export type AIProvider =
  | 'nvidia'
  | 'openai'
  | 'azure_openai'
  | 'self_hosted'
  | 'custom';

export type AIModelType =
  | 'chat'
  | 'completion'
  | 'embedding';

export interface ModelConfig {
  provider: AIProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  modelType: AIModelType;
  timeoutMs: number;
  maxTokens: number;
  temperature: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  customHeaders?: Record<string, string>;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ModelRequest {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stop?: string | string[];
  stream?: boolean;
  responseFormat?: { type: 'json_object' | 'text' };
  tools?: Tool[];
  toolChoice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  seed?: number;
  user?: string;
  metadata?: Record<string, unknown>;
}

export interface Tool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ModelResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: ModelChoice[];
  usage: ModelUsage;
  systemFingerprint?: string;
}

export interface ModelChoice {
  index: number;
  message: ChatMessage;
  finishReason: 'stop' | 'length' | 'tool_calls' | 'content_filter' | null;
  logprobs?: unknown;
}

export interface ModelUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  promptTokensDetails?: {
    cachedTokens?: number;
  };
  completionTokensDetails?: {
    reasoningTokens?: number;
  };
}

export interface EmbeddingRequest {
  input: string | string[];
  model?: string;
  encodingFormat?: 'float' | 'base64';
  dimensions?: number;
  user?: string;
}

export interface EmbeddingResponse {
  object: string;
  data: EmbeddingData[];
  model: string;
  usage: EmbeddingUsage;
}

export interface EmbeddingData {
  object: string;
  index: number;
  embedding: number[];
}

export interface EmbeddingUsage {
  promptTokens: number;
  totalTokens: number;
}

export interface ModelError extends Error {
  code: AIErrorCode;
  statusCode?: number;
  provider?: AIProvider;
  retryable: boolean;
  details?: Record<string, unknown>;
}

export type AIErrorCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'MODEL_NOT_FOUND'
  | 'CONTEXT_LENGTH_EXCEEDED'
  | 'INVALID_REQUEST'
  | 'SERVER_ERROR'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'CONTENT_FILTER'
  | 'QUOTA_EXCEEDED'
  | 'UNKNOWN_ERROR';

export interface ModelTelemetry {
  requestId: string;
  provider: AIProvider;
  model: string;
  modelVersion?: string;
  promptVersion?: string;
  schemaVersion?: string;
  routingDecision?: string;
  organizationId?: string;
  userId?: string;
  inputHash: string;
  outputHash?: string;
  timestamp: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  temperature: number;
  status: 'success' | 'error' | 'fallback';
  errorCode?: AIErrorCode;
  fallbackUsed?: boolean;
  fallbackFrom?: AIProvider;
}

export interface ModelInvocationRecord {
  id: string;
  organizationId: string;
  userId: string;
  requestId: string;
  provider: AIProvider;
  model: string;
  modelVersion: string;
  promptVersion: string;
  schemaVersion: string;
  routingDecision: string;
  inputHash: string;
  outputHash?: string;
  timestamp: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  temperature: number;
  status: 'success' | 'error' | 'fallback';
  errorCode?: AIErrorCode;
  fallbackUsed: boolean;
  fallbackFrom?: AIProvider;
  estimatedCostUsd: number;
  createdAt: string;
}

export interface PromptVersion {
  name: string;
  version: string;
  systemPrompt: string;
  userPromptTemplate: string;
  schemaVersion: string;
  description: string;
  createdAt: string;
  createdBy: string;
  isActive: boolean;
}

export interface ModelRoutingDecision {
  route: 'deterministic' | 'ml' | 'llm' | 'hybrid' | 'human_review';
  reason: string;
  deterministicConfidence?: number;
  mlConfidence?: number;
  estimatedCost?: number;
  estimatedLatencyMs?: number;
}

export interface CostTracking {
  documentsProcessed: number;
  recordsProcessed: number;
  deterministicCount: number;
  mlCount: number;
  llmCount: number;
  humanReviewCount: number;
  totalTokensUsed: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  estimatedAiCostUsd: number;
  averageLatencyMs: number;
  averageTokensPerDocument: number;
  averageAiCallsPerDocument: number;
}

export interface ModelHealth {
  provider: AIProvider;
  model: string;
  status: 'healthy' | 'degraded' | 'unavailable';
  lastCheck: string;
  latencyMs?: number;
  errorRate?: number;
  consecutiveFailures: number;
}