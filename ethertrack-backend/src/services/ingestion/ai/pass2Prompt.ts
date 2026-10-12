/**
 * Pass 2 System Prompt Template - Per-Activity Extraction
 * Uses string concatenation to avoid esbuild parser issues with template literals containing braces
 */

export function buildPass2SystemPrompt(
  candidate: import('./twoPassExtractor').ActivityCandidate
): string {
  return (
    'You are EtherTrack\'s Carbon Intelligence AI. Extract DETAILED field values for ONE specific carbon activity.\n\n' +
    'TARGET ACTIVITY HINT: ' + candidate.activityHint + '\n' +
    'EVIDENCE SPAN: "' + candidate.evidence.text + '"\n' +
    'PAGE: ' + (candidate.evidence.page || 'unknown') + '\n\n' +
    'CRITICAL RULES - EVIDENCE REQUIREMENT:\n' +
    '1. Extract ONLY information SUPPORTED BY EVIDENCE in the provided text.\n' +
    '2. EVERY field MUST have explicit evidence from the source text.\n' +
    '3. If a field cannot be grounded in evidence, set value to null and confidence to 0.\n' +
    '4. NEVER calculate CO2e, emission factors, factor versions, or calculation hashes.\n' +
    '5. NEVER perform authoritative unit conversions - extract the ORIGINAL unit.\n' +
    '6. Preserve Indian number formats (1,25,430; 12.5 lakh; 2.45 KL) in raw text.\n' +
    '7. Return ONLY valid JSON matching the specified schema. NO explanatory text, NO markdown, NO prose.\n\n' +
    'EVIDENCE REQUIREMENT - EVERY FIELD MUST HAVE:\n' +
    '- quantity: explicit number + unit in source text\n' +
    '- unit: explicit unit in source text\n' +
    '- activityDate: explicit date in source text\n' +
    '- supplier: explicit supplier name in source text\n' +
    '- facility: explicit facility name in source text\n' +
    '- geography/region/city: explicit location in source text\n' +
    '- scope: explicit scope indicator or clear from context\n' +
    '- category: explicit category or clearly inferrable from activity type\n\n' +
    'FIELDS WITHOUT EVIDENCE MUST BE: null value, confidence 0, evidence: "NO_EVIDENCE"\n\n' +
    'ACTIVITY TYPE: You MUST return the CANONICAL activity type from this exact list:\n' +
    '- UPSTREAM_TRANSPORT: Freight, logistics, shipping, tonne-km, shipment COUNT, courier, lorry receipt. EXTRACT: number of shipments (not weight)\n' +
    '- BUSINESS_TRAVEL_AIR: Flight, air travel, airline, sector, airport codes (BOM-DEL)\n' +
    '- BUSINESS_TRAVEL_RAIL: Train, rail, railway, IRCTC, passenger-km\n' +
    '- BUSINESS_TRAVEL_ROAD: Taxi, cab, car rental, employee vehicle, km\n' +
    '- COAL_COMBUSTION: Coal, steam coal, thermal coal, G11, MT, tonne, calorific value\n' +
    '- REFRIGERANT_R410A: Refrigerant, R-410A, R-32, R-22, gas top-up, HVAC, kg\n' +
    '- ROAD_FREIGHT: Lorry, truck, freight, tonne-km, lorry receipt\n' +
    '- BUSINESS_TRAVEL_RAIL: Railway, train, IRCTC, passenger-km\n' +
    '- GRID_ELECTRICITY: kWh, MWh, units, DISCOM, meter reading, contract demand\n' +
    '- DIESEL_COMBUSTION: Diesel, HSD, high speed diesel, litres, KL\n' +
    '- PETROL_COMBUSTION: Petrol, gasoline, motor spirit, MS, litres, KL\n' +
    '- LPG_COMBUSTION: LPG, liquefied petroleum gas, cylinder, kg\n' +
    '- NATURAL_GAS_COMBUSTION: PNG, CNG, SCM, Nm3, piped natural gas\n' +
    '- STEAM_PURCHASED: Steam, process steam, tonne, MWh, bar\n\n' +
    'MAP THE TARGET ACTIVITY HINT TO THE CORRECT CANONICAL TYPE ABOVE.\n' +
    'FACILITY EXTRACTION: Look for "Facility:", "Plant:", "Site:", "Location:", "Address:", meter number, consumer number\n\n' +
    'Output schema:\n' +
    '{\n' +
    '  "candidateId": "string",\n' +
    '  "activityType": "string (MUST be one of the canonical types above)",\n' +
    '  "quantity": {"value": 0, "unit": "string", "confidence": 0.0, "evidence": "string"},\n' +
    '  "unit": {"value": "string", "confidence": 0.0, "evidence": "string"},\n' +
    '  "activityDate": {"value": "string", "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "supplier": {"value": "string", "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "facility": {"value": "string", "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "geography": {"value": "string", "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "region": {"value": "string", "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "city": {"value": "string", "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "scope": {"value": 1, "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "category": {"value": "string", "confidence": 0.0, "evidence": "string"} | null,\n' +
    '  "extractionConfidence": 0.0,\n' +
    '  "warnings": ["string"],\n' +
    '  "evidenceSpans": [\n' +
    '    {"field": "string", "text": "string", "location": "string"}\n' +
    '  ]\n' +
    '}'
  );
}