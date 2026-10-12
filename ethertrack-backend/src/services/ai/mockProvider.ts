/**
 * ============================================================
 * AI MODEL GATEWAY - DETERMINISTIC MOCK PROVIDER
 * ============================================================
 * 
 * Test-only deterministic provider for Pass 2 extraction testing.
 * Returns known structured outputs for specific activity types.
 * 
 * NEVER use in production. NEVER include in production benchmarks.
 * ============================================================
 */

import { ModelProvider, ModelConfig, ModelRequest, ModelResponse, EmbeddingRequest, EmbeddingResponse, AIProvider } from './modelTypes';
import { BaseModelProvider } from './modelProvider';

export interface MockProviderScenario {
  activityType: string;
  response: Pass2MockOutput;
}

export interface Pass2MockOutput {
  candidateId: string;
  activityType: string;
  quantity: { value: number; unit: string; confidence: number; evidence: string };
  unit: { value: string; confidence: number; evidence: string };
  activityDate: { value: string; confidence: number; evidence: string } | null;
  supplier: { value: string; confidence: number; evidence: string } | null;
  facility: { value: string; confidence: number; evidence: string } | null;
  geography: { value: string; confidence: number; evidence: string } | null;
  region: { value: string; confidence: number; evidence: string } | null;
  city: { value: string; confidence: number; evidence: string } | null;
  scope: { value: 1 | 2 | 3; confidence: number; evidence: string } | null;
  category: { value: string; confidence: number; evidence: string } | null;
  extractionConfidence: number;
  warnings: string[];
  evidenceSpans: Array<{ field: string; text: string; location: string }>;
}

const MOCK_SCENARIOS: MockProviderScenario[] = [
  {
    activityType: 'electricity_consumption',
    response: {
      candidateId: 'A1',
      activityType: 'GRID_ELECTRICITY',
      quantity: { value: 12500, unit: 'kWh', confidence: 0.95, evidence: 'Consumption: 12,500 kWh' },
      unit: { value: 'kWh', confidence: 0.95, evidence: 'kWh' },
      activityDate: { value: '2024-08-15', confidence: 0.9, evidence: 'Billing Period: 01/08/2024 - 31/08/2024' },
      supplier: { value: 'MSEDCL', confidence: 0.95, evidence: 'MSEDCL' },
      facility: { value: 'Pune Plant', confidence: 0.8, evidence: 'Facility: Pune Plant' },
      geography: { value: 'INDIA', confidence: 0.9, evidence: 'Mumbai, Maharashtra' },
      region: { value: 'MAHARASHTRA', confidence: 0.8, evidence: 'State: Maharashtra' },
      city: { value: 'PUNE', confidence: 0.8, evidence: 'Pune' },
      scope: { value: 2, confidence: 0.95, evidence: 'Grid electricity' },
      category: { value: 'Purchased Electricity', confidence: 0.9, evidence: 'Electricity consumption' },
      extractionConfidence: 0.9,
      warnings: [],
      evidenceSpans: [
        { field: 'quantity', text: '12,500 kWh', location: 'electricity_charges' },
        { field: 'unit', text: 'kWh', location: 'electricity_charges' },
        { field: 'activityDate', text: 'Billing Period: 01/08/2024 - 31/08/2024', location: 'header' },
        { field: 'supplier', text: 'MSEDCL', location: 'header' },
        { field: 'facility', text: 'Facility: Pune Plant', location: 'details' },
        { field: 'geography', text: 'Mumbai, Maharashtra', location: 'address' },
        { field: 'region', text: 'MAHARASHTRA', location: 'address' },
        { field: 'city', text: 'PUNE', location: 'address' },
        { field: 'scope', text: 'Grid electricity', location: 'activity_type' },
        { field: 'category', text: 'Purchased Electricity', location: 'activity_type' }
      ]
    }
  },
  {
    activityType: 'diesel_combustion',
    response: {
      candidateId: 'A1',
      activityType: 'DIESEL_COMBUSTION',
      quantity: { value: 2400, unit: 'L', confidence: 0.95, evidence: 'Quantity: 2,400 L' },
      unit: { value: 'L', confidence: 0.95, evidence: 'L' },
      activityDate: { value: '2024-08-15', confidence: 0.9, evidence: 'Date: 15/08/2024' },
      supplier: { value: 'IOCL', confidence: 0.95, evidence: 'IOCL' },
      facility: { value: 'Ambattur, Chennai', confidence: 0.8, evidence: 'Factory Gate, Ambattur' },
      geography: { value: 'INDIA', confidence: 0.9, evidence: 'Chennai, Tamil Nadu' },
      region: { value: 'TAMIL NADU', confidence: 0.8, evidence: 'State: Tamil Nadu' },
      city: { value: 'CHENNAI', confidence: 0.8, evidence: 'Chennai' },
      scope: { value: 1, confidence: 0.95, evidence: 'Diesel combustion' },
      category: { value: 'Stationary Combustion', confidence: 0.9, evidence: 'Diesel combustion' },
      extractionConfidence: 0.9,
      warnings: [],
      evidenceSpans: [
        { field: 'quantity', text: '2,400 L', location: 'product_line' },
        { field: 'unit', text: 'L', location: 'product_line' },
        { field: 'activityDate', text: '15/08/2024', location: 'header' },
        { field: 'supplier', text: 'IOCL', location: 'header' },
        { field: 'facility', text: 'Factory Gate, Ambattur', location: 'delivery' },
        { field: 'geography', text: 'Chennai, Tamil Nadu', location: 'address' },
        { field: 'region', text: 'TAMIL NADU', location: 'address' },
        { field: 'city', text: 'CHENNAI', location: 'address' },
        { field: 'scope', text: 'Diesel combustion', location: 'activity_type' },
        { field: 'category', text: 'Stationary Combustion', location: 'activity_type' }
      ]
    }
  },
  {
    activityType: 'freight_transport',
    response: {
      candidateId: 'A1',
      activityType: 'UPSTREAM_TRANSPORT',
      quantity: { value: 1, unit: 'shipment', confidence: 0.95, evidence: 'Shipments: 1' },
      unit: { value: 'shipment', confidence: 0.95, evidence: 'Shipments: 1' },
      activityDate: { value: '2024-08-15', confidence: 0.9, evidence: 'Date: 15-Aug-2024' },
      supplier: { value: 'Blue Dart Express Ltd', confidence: 0.95, evidence: 'Blue Dart Express Ltd' },
      facility: { value: 'Pune Plant', confidence: 0.8, evidence: 'SHIP TO: Pune' },
      geography: { value: 'INDIA', confidence: 0.9, evidence: 'Mumbai to Pune' },
      region: { value: 'MAHARASHTRA', confidence: 0.8, evidence: 'State: Maharashtra' },
      city: { value: 'PUNE', confidence: 0.8, evidence: 'Pune' },
      scope: { value: 3, confidence: 0.95, evidence: 'Freight transport' },
      category: { value: 'TRANSPORT', confidence: 0.9, evidence: 'Freight transport' },
      extractionConfidence: 0.9,
      warnings: [],
      evidenceSpans: [
        { field: 'quantity', text: 'Shipments: 1', location: 'services' },
        { field: 'unit', text: 'Shipments: 1', location: 'services' },
        { field: 'activityDate', text: 'Date: 15-Aug-2024', location: 'header' },
        { field: 'supplier', text: 'Blue Dart Express Ltd', location: 'header' },
        { field: 'facility', text: 'SHIP TO: Pune', location: 'ship_to' },
        { field: 'geography', text: 'Mumbai to Pune', location: 'services' },
        { field: 'region', text: 'Maharashtra', location: 'bill_to' },
        { field: 'city', text: 'Pune', location: 'ship_to' },
        { field: 'scope', text: 'Freight transport', location: 'services' },
        { field: 'category', text: 'Freight transport', location: 'services' }
      ]
    }
  },
  {
    activityType: 'business_travel',
    response: {
      candidateId: 'A1',
      activityType: 'BUSINESS_TRAVEL_AIR',
      quantity: { value: 1150, unit: 'km', confidence: 0.95, evidence: 'Distance: 1,150 km' },
      unit: { value: 'km', confidence: 0.95, evidence: 'km' },
      activityDate: { value: '2024-08-15', confidence: 0.9, evidence: 'Date: 15-Aug-2024' },
      supplier: { value: 'Air India', confidence: 0.95, evidence: 'Air India' },
      facility: { value: 'Mumbai to Delhi', confidence: 0.8, evidence: 'From: Mumbai To: Delhi' },
      geography: { value: 'INDIA', confidence: 0.9, evidence: 'Mumbai to Delhi' },
      region: { value: 'MAHARASHTRA', confidence: 0.8, evidence: 'From: Mumbai' },
      city: { value: 'MUMBAI', confidence: 0.8, evidence: 'Mumbai' },
      scope: { value: 3, confidence: 0.95, evidence: 'Business air travel' },
      category: { value: 'Business Travel', confidence: 0.9, evidence: 'Air travel' },
      extractionConfidence: 0.9,
      warnings: [],
      evidenceSpans: [
        { field: 'quantity', text: '1,150 km', location: 'ticket_details' },
        { field: 'unit', text: 'km', location: 'ticket_details' },
        { field: 'activityDate', text: '15-Aug-2024', location: 'header' },
        { field: 'supplier', text: 'Air India', location: 'header' },
        { field: 'facility', text: 'From: Mumbai To: Delhi', location: 'route' },
        { field: 'geography', text: 'Mumbai to Delhi', location: 'route' },
        { field: 'region', text: 'MAHARASHTRA', location: 'departure' },
        { field: 'city', text: 'MUMBAI', location: 'departure' },
        { field: 'scope', text: 'Business air travel', location: 'activity_type' },
        { field: 'category', text: 'Business Travel', location: 'activity_type' }
      ]
    }
  },
  {
    activityType: 'waste_disposal',
    response: {
      candidateId: 'A1',
      activityType: 'WASTE_DISPOSAL',
      quantity: { value: 500, unit: 'L', confidence: 0.95, evidence: 'Quantity: 500 L' },
      unit: { value: 'L', confidence: 0.95, evidence: 'L' },
      activityDate: { value: '2024-08-10', confidence: 0.9, evidence: 'Date: 10-Aug-2024' },
      supplier: { value: 'Hazardous Waste Management Ltd', confidence: 0.95, evidence: 'Hazardous Waste Management Ltd' },
      facility: { value: 'Pune', confidence: 0.8, evidence: 'Plot 42, MIDC Pune' },
      geography: { value: 'INDIA', confidence: 0.9, evidence: 'Pune, Maharashtra' },
      region: { value: 'MAHARASHTRA', confidence: 0.8, evidence: 'State: Maharashtra' },
      city: { value: 'PUNE', confidence: 0.8, evidence: 'Pune' },
      scope: { value: 3, confidence: 0.95, evidence: 'Waste disposal' },
      category: { value: 'Waste Treatment', confidence: 0.9, evidence: 'Hazardous waste' },
      extractionConfidence: 0.9,
      warnings: [],
      evidenceSpans: [
        { field: 'quantity', text: '500 L', location: 'manifest' },
        { field: 'unit', text: 'L', location: 'manifest' },
        { field: 'activityDate', text: '10-Aug-2024', location: 'header' },
        { field: 'supplier', text: 'Hazardous Waste Management Ltd', location: 'header' },
        { field: 'facility', text: 'Plot 42, MIDC Pune', location: 'address' },
        { field: 'geography', text: 'Pune, Maharashtra', location: 'address' },
        { field: 'region', text: 'MAHARASHTRA', location: 'address' },
        { field: 'city', text: 'PUNE', location: 'address' },
        { field: 'scope', text: 'Waste disposal', location: 'activity_type' },
        { field: 'category', text: 'Waste Treatment', location: 'activity_type' }
      ]
    }
  }
];

const ACTIVITY_HINT_TO_TYPE: Record<string, string> = {
  'electricity_consumption': 'GRID_ELECTRICITY',
  'diesel_combustion': 'DIESEL_COMBUSTION',
  'petrol_combustion': 'PETROL_COMBUSTION',
  'lpg_combustion': 'LPG_COMBUSTION',
  'natural_gas_combustion': 'NATURAL_GAS_COMBUSTION',
  'freight_transport': 'UPSTREAM_TRANSPORT',
  'business_travel': 'BUSINESS_TRAVEL_AIR',
  'waste_disposal': 'WASTE_DISPOSAL',
  'refrigerant_leakage': 'REFRIGERANT_R410A',
  'purchased_goods': 'PURCHASED_GOODS',
  'coal_combustion': 'COAL_COMBUSTION',
  'other': 'UNKNOWN'
};

function findMockScenario(activityHint: string): Pass2MockOutput | null {
  const canonicalType = ACTIVITY_HINT_TO_TYPE[activityHint] || activityHint;
  const scenario = MOCK_SCENARIOS.find(s => s.activityType === activityHint);
  if (scenario) {
    return { ...scenario.response, candidateId: `mock-${Date.now()}` };
  }
  return null;
}

function buildMockResponse(mockOutput: Pass2MockOutput): string {
  return JSON.stringify(mockOutput, null, 2);
}

export class MockProvider extends BaseModelProvider {
  readonly provider: AIProvider = 'mock';
  readonly name = 'Deterministic Mock Provider';

  private scenarios: Map<string, Pass2MockOutput> = new Map();
  private defaultScenario: Pass2MockOutput | null = null;

  constructor() {
    super();
    for (const scenario of MOCK_SCENARIOS) {
      this.scenarios.set(scenario.activityType, scenario.response);
    }
  }

  addScenario(activityHint: string, output: Pass2MockOutput): void {
    this.scenarios.set(activityHint, output);
  }

  setDefaultScenario(output: Pass2MockOutput): void {
    this.defaultScenario = output;
  }

  protected async validateConfig(): Promise<void> {
  }

  protected async testConnection(): Promise<void> {
  }

  async chat(request: ModelRequest): Promise<ModelResponse> {
    const userMessage = request.messages.find(m => m.role === 'user')?.content || '';
    const systemMessage = request.messages.find(m => m.role === 'system')?.content || '';

    let activityHint = 'other';
    let candidateId = 'mock-candidate';
    
    const hintMatch = userMessage.match(/activityHint["\s:]+([a-z_]+)/i) ||
                      systemMessage.match(/TARGET ACTIVITY:\s*([a-z_]+)/i) ||
                      userMessage.match(/activity\s+[A-Za-z0-9-]+\s*\(([a-z_]+)\)/i);
    if (hintMatch) {
      activityHint = hintMatch[1].toLowerCase();
    }

    const candidateIdMatch = userMessage.match(/activity\s+([A-Za-z0-9-]+)\s*\(/i);
    if (candidateIdMatch) {
      candidateId = candidateIdMatch[1];
    }

    const mockOutput = findMockScenario(activityHint) || this.defaultScenario || MOCK_SCENARIOS[1].response;
    const content = buildMockResponse({ ...mockOutput, candidateId });

    return {
      id: `mock-${Date.now()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: 'mock-model',
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content
        },
        finishReason: 'stop'
      }],
      usage: {
        promptTokens: 100,
        completionTokens: 200,
        totalTokens: 300
      }
    };
  }

  async embed(request: EmbeddingRequest): Promise<EmbeddingResponse> {
    const input = Array.isArray(request.input) ? request.input : [request.input];
    return {
      object: 'list',
      data: input.map((_, i) => ({
        object: 'embedding',
        index: i,
        embedding: new Array(1536).fill(0).map(() => Math.random())
      })),
      model: request.model || 'mock-embedding',
      usage: {
        promptTokens: 10,
        totalTokens: 10
      }
    };
  }

  healthCheck(): Promise<{ healthy: boolean; latencyMs?: number; error?: string }> {
    return Promise.resolve({ healthy: true, latencyMs: 1 });
  }

  getModelInfo(): Promise<{ model: string; version?: string; capabilities: string[] }> {
    return Promise.resolve({
      model: 'mock-model',
      version: '1.0.0',
      capabilities: ['chat', 'deterministic', 'test-only']
    });
  }
}

export function createMockProvider(): MockProvider {
  return new MockProvider();
}

export function registerMockProvider(): void {
  const { modelRegistry } = require('./modelRegistry');
  const mockProvider = new MockProvider();
  modelRegistry.registerProvider(mockProvider, {
    provider: 'mock',
    baseUrl: 'mock://localhost',
    apiKey: 'mock-key',
    model: 'mock-model',
    modelType: 'chat',
    timeoutMs: 1000,
    maxTokens: 4096,
    temperature: 0,
  }, {
    priority: 0,
    enabled: true,
    isDefault: false,
  });
  console.log('[MockProvider] Registered for testing');
}

export { MOCK_SCENARIOS, ACTIVITY_HINT_TO_TYPE };