import { AIExtractionOrchestrator } from './src/services/ingestion/ai/extractionOrchestrator.ts';

const orchestrator = new AIExtractionOrchestrator();

const testDoc = `ELECTRICITY BILL
Bill Date: 2026-07-15
Consumer No: 1234567890
Meter No: MTR123456
DISCOM: TNEB
Billing Period: 2026-06-15 to 2026-07-15
Consumption: 125430 kWh
Amount: ₹9,85,320

DIESEL INVOICE
Invoice Date: 2026-07-15
Supplier: Indian Oil Corporation Limited (IOCL)
GSTIN: 33AAACI1681G1ZQ
Quantity: 2450 L
Rate: ₹89.50/L
Total: ₹2,19,275`;

const result = await orchestrator.processDocument(testDoc, {
  organizationId: 'org-test',
  sourceType: 'PDF',
  reportingPeriodId: 'period-2026-07',
  requestedBy: 'test-user',
  requestedAt: new Date().toISOString(),
});

console.log('Activities found:', result.activities.length);
for (const act of result.activities) {
  console.log('  - Activity:', act.classification?.activityType, '| Confidence:', act.confidence?.overall);
  console.log('    Fields:', JSON.stringify(act.reconstructedActivity?.fields, null, 2));
}