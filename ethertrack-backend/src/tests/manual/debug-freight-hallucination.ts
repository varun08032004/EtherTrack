import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { scanInput } from '../../services/ai/modelSecurity.ts';
import { discoverActivitiesPass1, extractActivityPass2, validateCompleteness, validateEvidenceGrounding, detectContradictions, createTwoPassExtractor, extractAndParseJSON } from '../../services/ingestion/ai/twoPassExtractor.ts';
import type { DocumentClassification, AIExtractionContext, Pass1Output, Pass2ExtractionOutput, ActivityCandidate } from '../../services/ingestion/ai/types';
import fs from 'fs';
import path from 'path';

const GOLD_FREIGHT_002 = `INVOICE

Blue Dart Express Ltd.
Blue Dart Centre, Sahar Airport Road, Andheri East, Mumbai - 400099
GSTIN: 27AAACB1234A1Z5
CIN: U63090MH1991PLC063892

BILL TO:
EtherTrack Manufacturing Pvt Ltd
Plot 42, MIDC Industrial Area, Pune - 411019
GSTIN: 27AAACE5678B2Z6
State: Maharashtra (27)

SHIP TO:
EtherTrack Manufacturing Pvt Ltd
Plot 42, MIDC Industrial Area, Pune - 411019
GSTIN: 27AAACE5678B2Z6

Invoice No: BD/2024-25/001254
Date: 15-Aug-2024
Due Date: 14-Sep-2024
LR No: BDLR123456789
Vehicle No: MH12AB1234
Driver: Rajesh Kumar
Contact: +91-9876543210

DESCRIPTION OF SERVICES:
Freight Transportation Services - Mumbai to Pune
Shipment Details:
  Origin: Mumbai (Bhiwandi Warehouse)
  Destination: Pune (MIDC Plant)
  Distance: 1,420 km
  Weight: 25,000 kg (25 tonnes)
  Shipments: 1

CHARGES:
Freight Charges: ₹ 1,25,000
Fuel Surcharge: ₹ 18,750
Toll Charges: ₹ 8,500
Loading/Unloading: ₹ 3,200
Documentation Fees: ₹ 500

Subtotal: ₹ 1,55,950
CGST (9%): ₹ 14,035.50
SGST (9%): ₹ 14,035.50
Total: ₹ 1,84,021

Payment Terms: Net 30 days
Bank Details: HDFC Bank, A/c: 50200012345678, IFSC: HDFC0001234

Declaration: We declare that this invoice shows the actual price of the services described and that all particulars are true and correct.`;

async function runForensicDebug() {
  console.log('=== FORENSIC DEBUG: gold-freight-002 ===\n');
  
  const classification: DocumentClassification = {
    documentType: 'FREIGHT_INVOICE',
    confidence: 0.95,
    strategy: 'HYBRID',
    carbonRelevant: true,
    routingDecision: 'llm',
  };
  
  const context: AIExtractionContext = {
    organizationId: 'org-ethertrack-demo',
    userId: 'user-debug',
    tenantId: 'tenant-demo',
    documentId: 'gold-freight-002',
    previousExtractions: [],
    semanticMappings: [],
    facilityRegistry: [],
    supplierRegistry: [],
  };

  const debugDir = path.join(process.cwd(), 'debug-output', 'gold-freight-002');
  fs.mkdirSync(debugDir, { recursive: true });

  function writeDebug(stage: string, data: any) {
    fs.writeFileSync(
      path.join(debugDir, `${stage.padStart(2, '0')}_${stage}.json`),
      JSON.stringify(data, null, 2)
    );
    console.log(`[WRITE] ${stage}.json`);
  }

  // 01_raw_document
  writeDebug('01_raw_document', { text: GOLD_FREIGHT_002, length: GOLD_FREIGHT_002.length });

  // 02_document_classification
  writeDebug('02_document_classification', classification);

  // 03_document_structure - basic text analysis
  const lines = GOLD_FREIGHT_002.split('\n');
  writeDebug('03_document_structure', {
    totalLines: lines.length,
    totalChars: GOLD_FREIGHT_002.length,
    hasTables: false,
    sections: [
      { name: 'header', lines: [0, 10] },
      { name: 'bill_to', lines: [11, 16] },
      { name: 'ship_to', lines: [17, 22] },
      { name: 'invoice_details', lines: [23, 29] },
      { name: 'services', lines: [30, 38] },
      { name: 'charges', lines: [39, 47] },
      { name: 'totals', lines: [48, 52] },
      { name: 'payment', lines: [53, 57] },
    ]
  });

  // 04_pass1_prompt - capture the actual prompt sent to model
  const pass1SystemPrompt = `You are EtherTrack's Carbon Intelligence AI. Your task is to DISCOVER carbon-relevant activities in enterprise documents.

CRITICAL RULES - ACTIVITY EXISTENCE GATE:
1. ONLY identify activities with EXPLICIT, MEASURABLE EVIDENCE in the source text.
2. An activity MUST have: (a) explicit quantity with unit, (b) clear activity type indication, (c) measurable unit.
4. Do NOT invent activities that are merely common, expected, or implied by document type.
5. Do NOT create activities from: metadata, headers, footers, totals, subtotals, taxes, discounts, payment terms.
6. Do NOT create activities from: document metadata, invoice numbers, dates, payment terms, contact info.
7. Every activity candidate MUST cite exact source text evidence with character positions.
8. Reject: GST amounts, tax lines, totals, subtotals, payment terms, invoice numbers, contact info.
9. Reject: document headers, footers, page numbers, page headers/footers.
10. Return ONLY valid JSON matching the specified schema. NO explanatory text, NO markdown, NO prose.

DOCUMENT TYPE HINTS:
- ELECTRICITY_BILL: Contains "kWh", "units consumed", "DISCOM", "meter reading", "contract demand"
- FUEL_INVOICE: Contains "diesel", "petrol", "LPG", "CNG", "PNG", "furnace oil", "coal", "biomass", "litres", "kg", "tonne"
- FREIGHT_INVOICE: Contains "freight", "transport", "logistics", "tonne-km", "shipment", "courier", "lorry receipt". EXTRACT: shipment COUNT (not weight)
- TRAVEL_DOCUMENT: Contains "flight", "air travel", "hotel", "rail", "train", "business travel", "passenger-km"
- PURCHASE_INVOICE: Contains "purchase", "procurement", "supplier invoice", "office supplies", "raw materials"
- WASTE_MANIFEST: Contains "waste", "landfill", "recycling", "incineration", "hazardous waste"
- PURCHASE_INVOICE (refrigerant): Contains "refrigerant", "R-410A", "R-22", "R-32", "gas top-up", "HVAC"

ACTIVITY HINTS - ONLY THESE ARE VALID:
- electricity_consumption: Grid electricity, kWh/MWh units
- diesel_combustion: Diesel, HSD, high speed diesel, litres/KL
- lpg_combustion: LPG, liquefied petroleum gas, kg/tonne
- natural_gas_combustion: PNG, CNG, natural gas, SCM/Nm3
- coal_combustion: Coal, steam coal, thermal coal, MT/tonne
- freight_transport: Freight, logistics, tonne-km, shipment COUNT (not weight)
- business_travel: Air travel, rail, hotel, passenger-km
- refrigerant_leakage: Refrigerant, R-410A, R-22, R-32, kg
- purchased_goods: Office supplies, raw materials, kg/tonne
- purchased_heat: Steam, heat, MWh/tonne
- coal_combustion: Coal, steam coal, thermal coal, MT/tonne

EXPLICIT REJECTION LIST - NEVER CREATE ACTIVITIES FOR:
- gst, cgst, sgst, igst, tax, tax amount, taxable value
- total, subtotal, grand total, invoice total, amount, amount payable
- invoice number, invoice date, invoice date, due date, payment terms
- gstin, gst no, gst number, pan, pan number, hsn, sac
- meter number, consumer number, contract demand, contract demand
- billing period, billing cycle, meter reading, current reading, previous reading
- payment, payment due, due date, bank details, ifsc, account
- contact, phone, email, address, pin code, state code
- page, page number, page of, continuation, continued
- header, footer, page header, page footer, letterhead
- terms, conditions, terms and conditions, late payment, penalty
- discount, discount amount, round off, rounding, adjustment
- cgst, sgst, igst, cess, tax, tax amount, tax rate

FREIGHT/LOGISTICS HARDENING - CRITICAL:
- A freight invoice with ONE shipment record = ONE activity (UPSTREAM_TRANSPORT)
- NEVER create separate activities for: freight charges, handling charges, fuel surcharge, toll charges, insurance, loading/unloading, detention, documentation fees
- A single "shipment" field = ONE activity (count shipments, not line items)
- Line items for: weight, distance, rate, fuel surcharge, toll = SAME activity
- Only MULTIPLE distinct shipments (different dates, origins, destinations) = multiple activities
- Document sections like "Freight Charges", "Surcharges", "Taxes" are NOT separate activities
- "Weight: 25 tonnes, Distance: 1,420 km" = ONE activity (calculate tkm internally, not extract)
- "Shipments: 1" = ONE activity (count = 1 shipments)

Output schema:
{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "electricity_consumption|diesel_combustion|lpg_combustion|natural_gas_combustion|freight_transport|business_travel|waste_disposal|refrigerant_leakage|purchased_goods|purchased_heat|coal_combustion|other",
      "confidence": 0.0-1.0,
      "evidence": {
        "text": "exact text span from document showing this activity",
        "page": 1,
        "section": "Electricity Charges",
        "startChar": 150,
        "endChar": 320
      },
      "candidateFields": {
        "quantity": {"value": "125430", "unit": "kWh", "rawText": "1,25,430 kWh"},
        "date": {"value": "2026-07-31", "rawText": "Billing Period: 01/07/2026 - 31/07/2026"},
        "supplier": {"value": "MSEDCL", "rawText": "MSEDCL"},
        "facility": {"value": "Pune Plant", "rawText": "Facility: Pune Manufacturing Plant"},
        "scope": 2
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 2,
    "hasTables": false,
    "sections": [
      {"name": "Electricity", "pageRange": [1, 1], "textPreview": "Electricity: Consumption: 1,25,430 kWh..."},
      {"name": "Diesel", "pageRange": [2, 2], "textPreview": "Diesel: Quantity: 2,450 L..."}
    ]
  },
  "warnings": []
}

Example output:
{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "electricity_consumption",
      "confidence": 0.98,
      "evidence": {"text": "Consumption: 1,25,430 kWh", "page": 1, "section": "Electricity", "startChar": 89, "endChar": 115},
      "candidateFields": {"quantity": {"value": "125430", "unit": "kWh", "rawText": "1,25,430 kWh"}, "date": {"value": "2026-07-31", "rawText": "Billing Period: 01/07/2026 - 31/07/2026"}, "supplier": {"value": "MSEDCL", "rawText": "MSEDCL"}, "facility": {"value": "Pune Manufacturing Plant", "rawText": "Facility: Pune Manufacturing Plant"}, "scope": 2},
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {"totalPages": 2, "hasTables": false, "sections": [{"name": "Electricity", "pageRange": [1, 1], "textPreview": "Electricity: Consumption: 1,25,430 kWh..."}]},
  "warnings": []
}`;

  const pass1Messages = [
    { role: 'system', content: pass1SystemPrompt },
    { role: 'user', content: GOLD_FREIGHT_002 },
    { role: 'assistant', content: '{' }
  ];

  writeDebug('04_pass1_prompt', { messages: pass1Messages });

  // 05_pass1_raw_response
  console.log('\n--- Calling Pass 1 (discoverActivitiesPass1) ---');
  const pass1Start = Date.now();
  let pass1RawResponse: string = '';
  try {
    const securityScan = scanInput({ messages: pass1Messages, metadata: {} });
    if (!securityScan.safe) {
      throw new Error(`Security scan failed: ${securityScan.threats.map(t => t.type).join(', ')}`);
    }

    const result = await aiModelGateway.generate(
      pass1Messages,
      {
        temperature: 0.1,
        maxTokens: 4096,
        routingDecision: 'llm',
        organizationId: context.organizationId,
        userId: context.userId,
      }
    );
    pass1RawResponse = result.content || '';
    writeDebug('05_pass1_raw_response', { 
      content: pass1RawResponse, 
      latencyMs: Date.now() - pass1Start,
      inputTokens: result.usage?.promptTokens,
      outputTokens: result.usage?.completionTokens,
    });
  } catch (error) {
    writeDebug('05_pass1_raw_response', { error: String(error) });
    throw error;
  }

  // 06_pass1_parsed_response
  let pass1Parsed: any = null;
  try {
    const { extractAndParseJSON } = await import('../../services/ingestion/ai/twoPassExtractor.mts');
    pass1Parsed = extractAndParseJSON(pass1RawResponse);
    writeDebug('06_pass1_parsed_response', { parsed: pass1Parsed });
  } catch (error) {
    writeDebug('06_pass1_parsed_response', { error: String(error) });
    throw error;
  }

  // 07_pass1_candidates
  const pass1Output: Pass1Output = pass1Parsed as Pass1Output;
  writeDebug('07_pass1_candidates', { 
    activities: pass1Output.activities,
    activityCount: pass1Output.activities.length,
    documentStructure: pass1Output.documentStructure,
    warnings: pass1Output.warnings,
    activityCountControl: pass1Output.activityCountControl,
  });

  // 08_existence_gate_results
  const originalCount = pass1Output.activities.length;
  const filteredActivities = pass1Output.activities.filter(candidate => {
    const hasQuantity = candidate.candidateFields?.quantity?.value && 
                        candidate.candidateFields?.quantity?.unit;
    const hasMeasurableUnit = candidate.candidateFields?.quantity?.unit && 
      ['kwh', 'mwh', 'gwh', 'l', 'kl', 'ml', 'kg', 'tonne', 'ton', 'km', 'tkm', 'pkm', 'shipment', 'scm', 'nm3', 'm3'].some(u => 
        candidate.candidateFields?.quantity?.unit?.toLowerCase().includes(u)
      );
    const hasValidHint = candidate.activityHint && 
      ['electricity_consumption', 'diesel_combustion', 'lpg_combustion', 
       'natural_gas_combustion', 'freight_transport', 'business_travel', 
       'waste_disposal', 'refrigerant_leakage', 'purchased_goods', 
       'purchased_heat', 'coal_combustion'].includes(candidate.activityHint);
    return hasQuantity && hasMeasurableUnit && hasValidHint;
  });
  writeDebug('08_existence_gate_results', {
    originalCount,
    filteredCount: filteredActivities.length,
    filteredOut: originalCount - filteredActivities.length,
    candidates: filteredActivities.map(c => ({
      candidateId: c.candidateId,
      activityHint: c.activityHint,
      confidence: c.confidence,
      hasQuantity: !!c.candidateFields?.quantity?.value,
      hasUnit: !!c.candidateFields?.quantity?.unit,
      validHint: ['electricity_consumption', 'diesel_combustion', 'lpg_combustion', 
       'natural_gas_combustion', 'freight_transport', 'business_travel', 
       'waste_disposal', 'refrigerant_leakage', 'purchased_goods', 
       'purchased_heat', 'coal_combustion'].includes(c.activityHint),
    })),
  });

  // 09_activity_classification_results - classify each candidate
  console.log('\n--- Classifying candidates ---');
  const { classifyActivity } = await import('../../services/ingestion/ai/activityClassifier.mts');
  const classificationResults = [];
  for (const candidate of filteredActivities) {
    const classification = await classifyActivity(candidate.activityHint, GOLD_FREIGHT_002, context);
    classificationResults.push({
      candidateId: candidate.candidateId,
      activityHint: candidate.activityHint,
      classification,
    });
  }
  writeDebug('09_activity_classification_results', { results: classificationResults });

  // 10_deduplication_results - check for duplicates
  const seenHints = new Map<string, ActivityCandidate[]>();
  for (const candidate of filteredActivities) {
    const key = candidate.activityHint;
    if (!seenHints.has(key)) seenHints.set(key, []);
    seenHints.get(key)!.push(candidate);
  }
  const duplicates = Array.from(seenHints.entries())
    .filter(([_, arr]) => arr.length > 1)
    .map(([hint, arr]) => ({ hint, count: arr.length, candidates: arr.map(c => c.candidateId) }));
  writeDebug('10_deduplication_results', { duplicates, uniqueHints: seenHints.size });

  // 11_pass2_prompts - generate Pass 2 prompts for each candidate
  const pass2Prompts = [];
  for (const candidate of filteredActivities) {
    const systemPrompt = `You are EtherTrack's Carbon Intelligence AI. Extract DETAILED field values for ONE specific carbon activity.

TARGET ACTIVITY: ${candidate.activityHint}
EVIDENCE SPAN: "${candidate.evidence.text}"
PAGE: ${candidate.evidence.page || 'unknown'}

CRITICAL RULES - EVIDENCE REQUIREMENT:
1. Extract ONLY information SUPPORTED BY EVIDENCE in the provided text.
2. EVERY field MUST have explicit evidence from the source text.
3. If a field cannot be grounded in evidence, set value to null and confidence to 0.
4. NEVER calculate CO2e, emission factors, factor versions, or calculation hashes.
5. NEVER perform authoritative unit conversions - extract the ORIGINAL unit.
6. Preserve Indian number formats (1,25,430; 12.5 lakh; 2.45 KL) in raw text.
7. Return ONLY valid JSON matching the specified schema. NO explanatory text, NO markdown, NO prose.

EVIDENCE REQUIREMENT - EVERY FIELD MUST HAVE:
- quantity: explicit number + unit in source text
- unit: explicit unit in source text
- activityDate: explicit date in source text
- supplier: explicit supplier name in source text
- facility: explicit facility name in source text
- geography/region/city: explicit location in source text
- scope: explicit scope indicator or clear from context

FREIGHT/LOGISTICS SPECIFIC:
- For freight_transport: extract shipment COUNT (not weight), distance, weight
- Weight and distance are properties of the SAME shipment activity
- Fuel surcharge, toll, loading = part of same activity, NOT separate

Output schema:
{
  "candidateId": "A1",
  "activityType": "UPSTREAM_TRANSPORT",
  "quantity": {"value": 1, "unit": "shipment", "confidence": 0.95, "evidence": "Shipments: 1"},
  "unit": {"value": "shipment", "confidence": 0.95, "evidence": "Shipments: 1"},
  "activityDate": {"value": "2024-08-15", "confidence": 0.9, "evidence": "Date: 15-Aug-2024"},
  "supplier": {"value": "Blue Dart Express Ltd", "confidence": 0.95, "evidence": "Blue Dart Express Ltd"},
  "facility": {"value": "Pune Plant", "confidence": 0.8, "evidence": "SHIP TO: Pune"},
  "geography": {"value": "INDIA", "confidence": 0.9, "evidence": "Mumbai to Pune"},
  "region": {"value": "MAHARASHTRA", "confidence": 0.8, "evidence": "State: Maharashtra"},
  "city": {"value": "PUNE", "confidence": 0.8, "evidence": "Pune"},
  "scope": {"value": 3, "confidence": 0.95, "evidence": "Freight transport"},
  "category": {"value": "TRANSPORT", "confidence": 0.9, "evidence": "Freight transport"},
  "extractionConfidence": 0.9,
  "warnings": [],
  "evidenceSpans": [
    {"field": "quantity", "text": "Shipments: 1", "location": "services"},
    {"field": "unit", "text": "Shipments: 1", "location": "services"},
    {"field": "activityDate", "text": "Date: 15-Aug-2024", "location": "header"},
    {"field": "supplier", "text": "Blue Dart Express Ltd", "location": "header"},
    {"field": "facility", "text": "SHIP TO: Pune", "location": "ship_to"},
    {"field": "geography", "text": "Mumbai to Pune", "location": "services"},
    {"field": "region", "text": "Maharashtra", "location": "bill_to"},
    {"field": "city", "text": "Pune", "location": "ship_to"},
    {"field": "scope", "text": "Freight transport", "location": "services"},
    {"field": "category", "text": "Freight transport", "location": "services"}
  ]
}`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: GOLD_FREIGHT_002 },
      { role: 'assistant', content: '{' }
    ];
    pass2Prompts.push({ candidateId: candidate.candidateId, messages });
  }
  writeDebug('11_pass2_prompts', { prompts: pass2Prompts });

  // 12_pass2_raw_responses
  console.log('\n--- Calling Pass 2 (extractActivityPass2) ---');
  const pass2RawResponses = [];
  const pass2ParsedResults = [];
  for (const { candidateId, messages } of pass2Prompts) {
    const candidate = filteredActivities.find(c => c.candidateId === candidateId)!;
    const pass2Start = Date.now();
    try {
      const securityScan = scanInput({ messages, metadata: {} });
      if (!securityScan.safe) {
        throw new Error(`Security scan failed: ${securityScan.threats.map(t => t.type).join(', ')}`);
      }

      const result = await aiModelGateway.generate(
        messages,
        {
          temperature: 0.1,
          maxTokens: 4096,
          routingDecision: 'llm',
          organizationId: context.organizationId,
          userId: context.userId,
        }
      );
      const rawContent = result.content || '';
      pass2RawResponses.push({
        candidateId,
        rawContent,
        latencyMs: Date.now() - pass2Start,
        inputTokens: result.usage?.promptTokens,
        outputTokens: result.usage?.completionTokens,
      });

      // Parse
      const { extractAndParseJSON } = await import('../../services/ingestion/ai/twoPassExtractor.mts');
      const parsed = extractAndParseJSON(rawContent);
      pass2ParsedResults.push({ candidateId, parsed });
    } catch (error) {
      pass2RawResponses.push({ candidateId, error: String(error) });
      pass2ParsedResults.push({ candidateId, error: String(error) });
    }
  }
  writeDebug('12_pass2_raw_responses', { responses: pass2RawResponses });
  writeDebug('13_pass2_parsed_results', { results: pass2ParsedResults });

  // 14_evidence_grounding
  const pass2Outputs: Pass2ExtractionOutput[] = pass2ParsedResults
    .filter(r => r.parsed)
    .map(r => r.parsed as Pass2ExtractionOutput);
  const evidenceValidation = validateEvidenceGrounding(GOLD_FREIGHT_002, pass2Outputs);
  writeDebug('14_evidence_grounding', { validation: evidenceValidation });

  // 15_final_activities
  const extractor = createTwoPassExtractor();
  const fullResult = await extractor.extract(GOLD_FREIGHT_002, classification, context);
  writeDebug('15_final_activities', { 
    finalActivities: fullResult.finalActivities,
    validation: fullResult.validation,
    evidenceValidation: fullResult.evidenceValidation,
    contradictions: fullResult.contradictions,
    metadata: fullResult.metadata,
  });

  // 16_normalized_activities
  const { ActivityNormalizationEngine } = await import('../../services/activityNormalizationEngine.mts');
  const normalizationEngine = new ActivityNormalizationEngine();
  const normalizedActivities = [];
  for (const activity of fullResult.finalActivities) {
    const normalized = await normalizationEngine.normalize(activity, context);
    normalizedActivities.push(normalized);
  }
  writeDebug('16_normalized_activities', { activities: normalizedActivities });

  // 17_factor_resolution
  const { FactorResolutionService } = await import('../../services/factorResolutionService.mts');
  const factorService = new FactorResolutionService();
  const factorResolutions = [];
  for (const activity of normalizedActivities) {
    try {
      const factor = await factorService.resolveFactor({
        activityType: activity.classification.activityType,
        scope: activity.classification.scope,
        geography: activity.reconstructedActivity.fields.geography?.value || 'INDIA',
        unit: activity.reconstructedActivity.fields.unit?.value,
        date: new Date(activity.reconstructedActivity.fields.activityDate?.value || new Date().toISOString()),
      }, context.organizationId);
      factorResolutions.push({ activityId: activity.activityId, factor });
    } catch (error) {
      factorResolutions.push({ activityId: activity.activityId, error: String(error) });
    }
  }
  writeDebug('17_factor_resolution', { resolutions: factorResolutions });

  // 18_calculation_request
  const calculationRequests = normalizedActivities.map(activity => ({
    activityId: activity.activityId,
    activityType: activity.classification.activityType,
    quantity: activity.reconstructedActivity.fields.quantity?.value,
    unit: activity.reconstructedActivity.fields.unit?.value,
    scope: activity.classification.scope,
    factor: factorResolutions.find(f => f.activityId === activity.activityId)?.factor,
  }));
  writeDebug('18_calculation_request', { requests: calculationRequests });

  // 19_final_calculation
  const { CalculationEngine } = await import('../../services/calculationEngine/CalculationEngine.mts');
  const calcEngine = new CalculationEngine();
  const calculations = [];
  for (const req of calculationRequests) {
    if (req.factor) {
      try {
        const result = await calcEngine.calculate({
          activityType: req.activityType,
          quantity: req.quantity!,
          unit: req.unit!,
          factor: req.factor,
          scope: req.scope,
          date: new Date(),
        }, context.organizationId);
        calculations.push({ activityId: req.activityId, result });
      } catch (error) {
        calculations.push({ activityId: req.activityId, error: String(error) });
      }
    }
  }
  writeDebug('19_final_calculation', { calculations });

  // Summary
  console.log('\n=== FORENSIC DEBUG SUMMARY ===');
  console.log(`Pass 1 candidates discovered: ${pass1Output.activities.length}`);
  console.log(`After existence gate: ${filteredActivities.length}`);
  console.log(`Pass 2 extractions: ${pass2Outputs.length}`);
  console.log(`Final activities: ${fullResult.finalActivities.length}`);
  console.log(`Evidence validation: ${evidenceValidation.isValid ? 'PASS' : 'FAIL'}`);
  console.log(`Unsupported fields: ${evidenceValidation.unsupportedFields.length}`);
  console.log(`Debug output written to: ${debugDir}`);
}

runForensicDebug().catch(console.error);