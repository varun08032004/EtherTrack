/**
 * ============================================================
 * AI MODEL GATEWAY - CONFIGURATION
 * ============================================================
 * 
 * Environment-based configuration for AI model providers.
 * ============================================================
 */

import { AIProvider, ModelConfig } from './modelTypes';

export interface GatewayEnvConfig {
  provider: AIProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  modelType: 'chat' | 'completion' | 'embedding';
  timeoutMs: number;
  maxTokens: number;
  temperature: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  customHeaders?: Record<string, string>;
}

export function loadGatewayConfig(): GatewayEnvConfig | null {
  const provider = (process.env.AI_PROVIDER as AIProvider) || 'nvidia';
  const baseUrl = process.env.AI_BASE_URL;
  const apiKey = process.env.AI_API_KEY;
  
  if (!baseUrl || !apiKey) {
    return null;
  }

  return {
    provider,
    baseUrl,
    apiKey,
    model: process.env.AI_MODEL || 'nemotron-3-ultra',
    modelType: 'chat',
    timeoutMs: parseInt(process.env.AI_TIMEOUT_MS || '120000', 10),
    maxTokens: parseInt(process.env.AI_MAX_TOKENS || '4096', 10),
    temperature: parseFloat(process.env.AI_TEMPERATURE || '0.1'),
    topP: process.env.AI_TOP_P ? parseFloat(process.env.AI_TOP_P) : undefined,
    frequencyPenalty: process.env.AI_FREQUENCY_PENALTY ? parseFloat(process.env.AI_FREQUENCY_PENALTY) : undefined,
    presencePenalty: process.env.AI_PRESENCE_PENALTY ? parseFloat(process.env.AI_PRESENCE_PENALTY) : undefined,
    customHeaders: process.env.AI_CUSTOM_HEADERS ? JSON.parse(process.env.AI_CUSTOM_HEADERS) : undefined,
  };
}

export function createModelConfig(envConfig: GatewayEnvConfig): ModelConfig {
  return {
    provider: envConfig.provider,
    baseUrl: envConfig.baseUrl,
    apiKey: envConfig.apiKey,
    model: envConfig.model,
    modelType: envConfig.modelType,
    timeoutMs: envConfig.timeoutMs,
    maxTokens: envConfig.maxTokens,
    temperature: envConfig.temperature,
    topP: envConfig.topP,
    frequencyPenalty: envConfig.frequencyPenalty,
    presencePenalty: envConfig.presencePenalty,
    customHeaders: envConfig.customHeaders,
  };
}

export const DEFAULT_MODEL_CONFIGS: Record<AIProvider, Partial<ModelConfig>> = {
  nvidia: {
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    model: 'nemotron-3-ultra',
    timeoutMs: 120000,
    maxTokens: 4096,
    temperature: 0.1,
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4-turbo-preview',
    timeoutMs: 30000,
    maxTokens: 4096,
    temperature: 0.1,
  },
  azure_openai: {
    baseUrl: '', // Must be set per deployment
    model: '', // Deployment name
    timeoutMs: 30000,
    maxTokens: 4096,
    temperature: 0.1,
  },
  self_hosted: {
    baseUrl: '', // Must be set
    model: '', // Must be set
    timeoutMs: 30000,
    maxTokens: 4096,
    temperature: 0.1,
  },
  custom: {
    baseUrl: '', // Must be set
    model: '', // Must be set
    timeoutMs: 30000,
    maxTokens: 4096,
    temperature: 0.1,
  },
};

export function validateModelConfig(config: ModelConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!config.provider) errors.push('Provider is required');
  if (!config.baseUrl) errors.push('Base URL is required');
  if (!config.apiKey) errors.push('API key is required');
  if (!config.model) errors.push('Model name is required');
  if (config.timeoutMs <= 0) errors.push('Timeout must be positive');
  if (config.maxTokens <= 0) errors.push('Max tokens must be positive');
  if (config.temperature < 0 || config.temperature > 2) errors.push('Temperature must be between 0 and 2');
  if (config.topP !== undefined && (config.topP < 0 || config.topP > 1)) errors.push('Top-p must be between 0 and 1');
  
  return { valid: errors.length === 0, errors };
}

export const MODEL_COST_PER_1K_TOKENS: Record<string, { input: number; output: number }> = {
  'nemotron-3-ultra': { input: 0.001, output: 0.001 },
  'nemotron-4-ultra': { input: 0.002, output: 0.002 },
  'gpt-4-turbo-preview': { input: 0.01, output: 0.03 },
  'gpt-4': { input: 0.03, output: 0.06 },
  'gpt-3.5-turbo': { input: 0.0005, output: 0.0015 },
  'gpt-3.5-turbo-16k': { input: 0.001, output: 0.002 },
};

export function estimateCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_COST_PER_1K_TOKENS[model] || { input: 0.002, output: 0.002 };
  return (inputTokens / 1000) * pricing.input + (outputTokens / 1000) * pricing.output;
}