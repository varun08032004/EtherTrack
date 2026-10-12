/**
 * Pass 1: Activity Discovery
 */

import { aiModelGateway } from '../../ai/modelGateway.mts';
import { scanInput } from '../../ai/modelSecurity';
import { extractAndParseJSON } from './quantityNormalizer';
import { PASS1_SYSTEM_PROMPT } from './prompts';
import type { DocumentClassification, AIExtractionContext } from './types';

export interface ActivityCandidate {
  candidateId: string;
  activityHint: string;
  confidence: number;
  evidence: {
    text: string;
    page?: number;
    section?: string;
    startChar?: number;
    endChar?: number;
  };
  candidateFields: {
    quantity?: { value: string; unit: string; rawText: string };
    date?: { value: string; rawText: string };
    supplier?: { value: string; rawText: string };
    facility?: { value: string; rawText: string };
    scope?: 1 | 2 | 3;
  };
  pageNumbers: number[];
  requiresExtraction: boolean;
}

export interface Pass1Output {
  activities: ActivityCandidate[];
  documentStructure: {
    totalPages: number;
    hasTables: boolean;
    sections: Array<{ name: string; pageRange: [number, number]; textPreview: string }>;
  };
  warnings: string[];
  activityCountControl?: {
    expectedMax: number;
    discovered: number;
    filtered: number;
    reason: string;
  };
}

export async function discoverActivitiesPass1(
  textContent: string,
  classification: DocumentClassification,
  context: AIExtractionContext
): Promise<Pass1Output> {
  const systemPrompt = PASS1_SYSTEM_PROMPT;

  const securityScan = scanInput({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: textContent }
    ],
    metadata: {}
  });

  if (!securityScan.safe) {
    throw new Error('Security scan failed: ' + securityScan.threats.map(t => t.type).join(', '));
  }

const activityHintMap: Record<string, string> = {
  ELECTRICITY_BILL: 'electricity_consumption',
  FUEL_INVOICE: 'diesel_combustion',
  FREIGHT_INVOICE: 'freight_transport',
  TRAVEL_DOCUMENT: 'business_travel',
  WASTE_MANIFEST: 'waste_disposal',
  PURCHASE_INVOICE: 'purchased_goods',
  REFRIGERANT_DOCUMENT: 'refrigerant_leakage',
  PRODUCTION_REPORT: 'coal_combustion',
  ERP_EXPORT: 'purchased_goods',
  BANK_STATEMENT: 'purchased_goods',
  UNKNOWN: 'other',
  MULTI_ACTIVITY_DOCUMENT: 'other',
};

const exampleMap: Record<string, string> = {
  ELECTRICITY_BILL: `{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "electricity_consumption",
      "confidence": 0.95,
      "evidence": {
        "text": "Consumption: 12,500 kWh",
        "page": 1,
        "section": "Electricity",
        "startChar": 100,
        "endChar": 150
      },
      "candidateFields": {
        "quantity": {"value": 12500, "unit": "kWh", "rawText": "12,500 kWh"},
        "date": {"value": "2024-08-15", "rawText": "15/08/2024"},
        "supplier": {"value": "MSEDCL", "rawText": "MSEDCL"},
        "facility": {"value": "Pune Plant", "rawText": "Pune Plant"},
        "scope": 2
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": [{"name": "Electricity", "pageRange": [1,1], "textPreview": "Electricity Charges..."}]
  },
  "warnings": []}`,
  FUEL_INVOICE: `{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "diesel_combustion",
      "confidence": 0.95,
      "evidence": {
        "text": "Product: Diesel HSD\\nQuantity: 2,400 L\\nRate: Rs 88.50/L",
        "page": 1,
        "section": "Invoice",
        "startChar": 50,
        "endChar": 150
      },
      "candidateFields": {
        "quantity": {"value": 2400, "unit": "L", "rawText": "2,400 L"},
        "date": {"value": "2024-08-15", "rawText": "15/08/2024"},
        "supplier": {"value": "IOCL", "rawText": "IOCL"},
        "facility": {"value": "Ambattur, Chennai", "rawText": "Factory Gate, Ambattur"},
        "scope": 1
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": [{"name": "Invoice", "pageRange": [1,1], "textPreview": "Diesel HSD..."}]
  },
  "warnings": []}`,
  FREIGHT_INVOICE: `{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "freight_transport",
      "confidence": 0.95,
      "evidence": {
        "text": "Freight Charges - Road Transport\\nDistance: 150 km\\nWeight: 2.5 tonnes\\nShipments: 1",
        "page": 1,
        "section": "Invoice",
        "startChar": 50,
        "endChar": 200
      },
      "candidateFields": {
        "quantity": {"value": 375, "unit": "tonne-km", "rawText": "Distance: 150 km, Weight: 2.5 tonnes"},
        "date": {"value": "2024-08-15", "rawText": "Date: 15-Aug-2024"},
        "supplier": {"value": "Blue Dart Express Ltd.", "rawText": "Blue Dart Express Ltd."},
        "facility": {"value": "Mumbai to Pune", "rawText": "From: Mumbai To: Pune"},
        "scope": 3
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": [{"name": "Invoice", "pageRange": [1,1], "textPreview": "Freight Charges..."}]
  },
  "warnings": []}`,
  TRAVEL_DOCUMENT: `{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "business_travel",
      "confidence": 0.95,
      "evidence": {
        "text": "Flight: AI 801\\nFrom: Mumbai (BOM) To: Delhi (DEL)\\nDistance: 1,150 km",
        "page": 1,
        "section": "Ticket",
        "startChar": 50,
        "endChar": 150
      },
      "candidateFields": {
        "quantity": {"value": 1150, "unit": "km", "rawText": "1,150 km"},
        "date": {"value": "2024-08-15", "rawText": "15-Aug-2024"},
        "supplier": {"value": "Air India", "rawText": "Air India"},
        "facility": {"value": "Mumbai to Delhi", "rawText": "From: Mumbai To: Delhi"},
        "scope": 3
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": [{"name": "Ticket", "pageRange": [1,1], "textPreview": "Flight AI 801..."}]
  },
  "warnings": []}`,
  WASTE_MANIFEST: `{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "waste_disposal",
      "confidence": 0.95,
      "evidence": {
        "text": "Waste Description: Used Oil (Hazardous)\\nQuantity: 500 L\\nTreatment: Recycling",
        "page": 1,
        "section": "Manifest",
        "startChar": 50,
        "endChar": 150
      },
      "candidateFields": {
        "quantity": {"value": 500, "unit": "L", "rawText": "500 L"},
        "date": {"value": "2024-08-10", "rawText": "10-Aug-2024"},
        "supplier": {"value": "Hazardous Waste Management Ltd", "rawText": "Hazardous Waste Management Ltd"},
        "facility": {"value": "Pune", "rawText": "Plot 42, MIDC Pune"},
        "scope": 3
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": [{"name": "Manifest", "pageRange": [1,1], "textPreview": "Used Oil..."}]
  },
  "warnings": []}`,
  PURCHASE_INVOICE: `{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "purchased_goods",
      "confidence": 0.95,
      "evidence": {
        "text": "Product: Office Paper\\nQuantity: 500 kg\\nRate: Rs 45/kg",
        "page": 1,
        "section": "Invoice",
        "startChar": 50,
        "endChar": 150
      },
      "candidateFields": {
        "quantity": {"value": 500, "unit": "kg", "rawText": "500 kg"},
        "date": {"value": "2024-08-15", "rawText": "15/08/2024"},
        "supplier": {"value": "Stationery Co", "rawText": "Stationery Co"},
        "facility": {"value": "Office", "rawText": "Office"},
        "scope": 3
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": [{"name": "Invoice", "pageRange": [1,1], "textPreview": "Office Paper..."}]
  },
  "warnings": []}`,
};

const expectedHint = activityHintMap[classification.documentType] || 'other';
const example = exampleMap[classification.documentType] || exampleMap.FUEL_INVOICE;

const userMessage = `Extract carbon activities from this document. Return ONLY valid JSON matching the schema exactly.

Document:
${textContent}

JSON format (example for FORMAT only - extract from YOUR document):
${example}

IMPORTANT: The document type is ${classification.documentType}. Expected activity hint: "${expectedHint}". Extract from YOUR document using the correct activity hint and values from YOUR document text.
`;

  const result = await aiModelGateway.generate(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ],
    {
      temperature: 0.1,
      maxTokens: 4096,
      responseFormat: { type: 'json_object' },
      routingDecision: 'llm',
      organizationId: context.organizationId,
      userId: context.userId,
    }
  );

  let parsed: unknown = null;
  if (result.content) {
    parsed = extractAndParseJSON(result.content);
  }

  if (!parsed) {
    throw new Error('Pass 1: Failed to parse JSON response. Raw: ' + result.content?.substring(0, 500));
  }

  const output = parsed as Pass1Output;

  if (!output.activities || !Array.isArray(output.activities)) {
    throw new Error('Pass 1: Invalid output structure - missing activities array');
  }

  const originalCount = output.activities.length;
  output.activities = output.activities.filter(candidate => {
    const hasQuantity = candidate.candidateFields?.quantity?.value &&
                        candidate.candidateFields?.quantity?.unit;
    const hasMeasurableUnit = candidate.candidateFields?.quantity?.unit &&
      ['kwh', 'mwh', 'gwh', 'l', 'kl', 'ml', 'kg', 'tonne', 'ton', 'km', 'tkm', 'pkm', 'shipment', 'scm', 'nm3', 'm3', 'cylinder'].some(u =>
        candidate.candidateFields?.quantity?.unit?.toLowerCase().includes(u)
      );
    const hasValidHint = candidate.activityHint &&
      ['electricity_consumption', 'diesel_combustion', 'petrol_combustion', 'lpg_combustion',
       'natural_gas_combustion', 'freight_transport', 'business_travel',
       'waste_disposal', 'refrigerant_leakage', 'purchased_goods',
       'purchased_heat', 'coal_combustion'].includes(candidate.activityHint);

    return hasQuantity && hasMeasurableUnit && hasValidHint;
  });

  const filteredCount = output.activities.length;
  const maxActivities = 5;
  if (output.activities.length > maxActivities) {
    output.activities.sort((a, b) => b.confidence - a.confidence);
    output.activities = output.activities.slice(0, maxActivities);
  }

  output.activityCountControl = {
    expectedMax: maxActivities,
    discovered: originalCount,
    filtered: originalCount - output.activities.length,
    reason: originalCount > maxActivities ? 'Limited to ' + maxActivities + ' activities (was ' + originalCount + ')' : 'Within limits'
  };

  return output;
}