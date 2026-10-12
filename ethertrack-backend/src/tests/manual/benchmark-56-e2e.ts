import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ConcurrencyLimiter } from '../../services/ai/resilience';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';
import { randomUUID } from 'crypto';

interface BenchmarkResult {
  exampleId: string;
  expectedDocType: string;
  predictedDocType: string;
  docTypeMatch: boolean;
  providerLatencyMs: number;
  providerFailures: number;
  providerFinalSuccess: boolean;
  activities: Array<{
    expectedActivity: string;
    predictedActivity: string;
    activityMatch: boolean;
    expectedQuantity: number;
    predictedQuantity: number;
    quantityMatch: boolean;
    expectedUnit: string;
    predictedUnit: string;
    unitMatch: boolean;
    expectedDate: string;
    predictedDate: string;
    dateMatch: boolean;
    expectedSupplier: string;
    predictedSupplier: string;
    supplierMatch: boolean;
    expectedFacility: string;
    predictedFacility: string;
    facilityMatch: boolean;
    expectedScope: number;
    predictedScope: number;
    scopeMatch: boolean;
    expectedCategory: string;
    predictedCategory: string;
    categoryMatch: boolean;
    evidenceCoverage: boolean;
    hallucination: boolean;
    firstWrongStage: string | null;
  }>;
  overallStatus: 'SUCCESS' | 'PROVIDER_FAILURE' | 'SEMANTIC_FAILURE';
}

async function main() {
  console.log('=== 56-Example Clean E2E Benchmark ===\n');

  await aiModelGateway.initialize();

  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();

  const factorService = new FactorResolutionService();
  const calculationEngine = new CalculationEngine();
  await calculationEngine.initialize();

  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });

  const testExamples = EXAMPLES_BY_SPLIT.test;
  console.log(`Testing ${testExamples.length} examples from test split\n`);

  const results: BenchmarkResult[] = [];
  const limiter = new ConcurrencyLimiter({ maxConcurrency: 1, queueTimeoutMs: 600000 });

  let completed = 0;

  for (const example of testExamples) {
    completed++;
    console.log(`\n[${completed}/${testExamples.length}] ${example.id} (${example.document.documentType})`);

    const exampleStartTime = Date.now();
    let providerFailures = 0;
    let providerFinalSuccess = false;
    let providerLatencyMs = 0;
    let firstWrongStage: string | null = null;

    try {
      // Build document text
      let documentText = '';
      if (example.activities && example.activities.length > 0) {
        documentText = example.activities.map(a => a.rawText).join('\n\n');
      } else if (example.document.rawText) {
        documentText = example.document.rawText;
      } else {
        const parts = [];
        if (example.document.supplier) parts.push(`Supplier: ${example.document.supplier}`);
        if (example.document.invoiceNumber) parts.push(`Invoice: ${example.document.invoiceNumber}`);
        if (example.document.documentDate) parts.push(`Date: ${example.document.documentDate}`);
        if (example.document.facility) parts.push(`Facility: ${example.document.facility}`);
        if (example.document.billingPeriodStart && example.document.billingPeriodEnd) {
          parts.push(`Billing Period: ${example.document.billingPeriodStart} - ${example.document.billingPeriodEnd}`);
        }
        for (const act of example.activities) {
          parts.push(act.rawText);
        }
        if (example.document.totalAmount) parts.push(`Total: ${example.document.totalAmount}`);
        if (example.document.hasGST) parts.push('GST');
        documentText = parts.join('\n');
      }

      const context = {
        organizationId: '00000000-0000-0000-0000-000000000001',
        userId: '00000000-0000-0000-0000-000000000002',
        reportingPeriodId: example.document.reportingPeriodId,
        facilityId: example.document.facilityId,
      };

      // Stage 1: ML Document Classification
      let classification;
      try {
        const classStart = Date.now();
        classification = await classifyDocumentML(documentText, 'text/plain', {
          hasText: true,
          fileName: example.document.fileName,
        });
        const classLatency = Date.now() - classStart;
        console.log(`  Doc Classification: ${classification.documentType} (conf: ${classification.confidence.toFixed(2)}, ${classLatency}ms)`);

        if (classification.documentType !== example.document.documentType) {
          firstWrongStage = 'DOCUMENT_CLASSIFICATION';
        }
      } catch (e) {
        console.log(`  Doc Classification: FAILED - ${e.message}`);
        firstWrongStage = 'DOCUMENT_CLASSIFICATION';
        throw e;
      }

      // Stage 2: Two-Pass AI Extraction
      let twoPassResult;
      try {
        const extractStart = Date.now();
        twoPassResult = await twoPassExtractor.extract(documentText, classification, context);
        const extractLatency = Date.now() - extractStart;
        console.log(`  Two-Pass Extraction: ${twoPassResult.finalActivities.length} activities (${extractLatency}ms)`);
        providerLatencyMs = extractLatency;
        providerFinalSuccess = true;
      } catch (e) {
        providerFailures++;
        console.log(`  Two-Pass Extraction: FAILED - ${e.message}`);
        firstWrongStage = 'ACTIVITY_EXTRACTION';
        throw e;
      }

      // Stage 3: Evidence Validation
      if (twoPassResult.validation.recommendation !== 'ACCEPT') {
        console.log(`  Evidence Validation: ${twoPassResult.validation.recommendation}`);
        if (!firstWrongStage) firstWrongStage = 'EVIDENCE_VALIDATION';
      }

      // Stage 4: Activity Normalization
      let normalizedActivities;
      try {
        normalizedActivities = [];
        for (const act of twoPassResult.finalActivities) {
          const rawInput = {
            date: act.reconstructedActivity.fields.activityDate?.value || new Date().toISOString().split('T')[0],
            activity: act.reconstructedActivity.fields.activityType?.value || '',
            quantity: act.reconstructedActivity.fields.quantity?.value || 0,
            unit: act.reconstructedActivity.fields.unit?.value || '',
            scope: act.reconstructedActivity.fields.scope?.value,
            category: act.reconstructedActivity.fields.category?.value,
            geography: act.reconstructedActivity.fields.geography?.value || 'IN',
          };
          const normResult = await normalizationEngine.normalize(rawInput);
          normalizedActivities.push(normResult);
        }
        console.log(`  Normalization: ${normalizedActivities.length} activities normalized`);
      } catch (e) {
        console.log(`  Normalization: FAILED - ${e.message}`);
        if (!firstWrongStage) firstWrongStage = 'NORMALIZATION';
        throw e;
      }

      // Stage 5: Factor Resolution
      let resolvedFactors = [];
      try {
        for (const normAct of normalizedActivities) {
          const factorInput = {
            activityType: normAct.activityType,
            geography: normAct.geography || 'IN',
            sector: normAct.sector,
            scope: normAct.scope || 1,
            calculationDate: normAct.activityDate || new Date().toISOString().split('T')[0],
            methodologyVersion: 'GHG_PROTOCOL_CORPORATE',
            unit: normAct.unit,
            factorCode: undefined,
            factorVersionId: undefined,
            organizationId: context.organizationId,
            facilityId: context.facilityId,
          };
          const factor = await factorService.resolveFactor(factorInput);
          resolvedFactors.push(factor);
        }
        console.log(`  Factor Resolution: ${resolvedFactors.length} factors resolved`);
      } catch (e) {
        console.log(`  Factor Resolution: FAILED - ${e.message}`);
        if (!firstWrongStage) firstWrongStage = 'FACTOR_RESOLUTION';
        throw e;
      }

      // Stage 6: Calculation
      let calculations = [];
      try {
        for (let i = 0; i < normalizedActivities.length; i++) {
          const act = normalizedActivities[i];
          const factor = resolvedFactors[i];
          const calcResult = await calculationEngine.calculate({
            activityType: act.activityType,
            quantity: typeof act.normalizedQuantity === 'object' ? act.normalizedQuantity.toString() : String(act.normalizedQuantity || 0),
            unit: act.normalizedUnit || '',
            geography: act.geography || 'IN',
            scope: act.scope || 1,
            facilityId: act.facilityId,
            factor: factor?.factorCode,
            factorVersionId: factor?.factorVersionId,
            organizationId: context.organizationId,
          });
          calculations.push(calcResult);
        }
        console.log(`  Calculation: ${calculations.length} calculations completed`);
      } catch (e) {
        console.log(`  Calculation: FAILED - ${e.message}`);
        if (!firstWrongStage) firstWrongStage = 'CALCULATION';
        throw e;
      }

      // Compare with expected
      const activityResults = [];
      for (let i = 0; i < example.activities.length; i++) {
        const expected = example.activities[i];
        const predicted = twoPassResult.finalActivities[i];

        const activityMatch = predicted && predicted.reconstructedActivity?.fields?.activityType?.value === expected.activityType;
        const quantityMatch = predicted && Math.abs(predicted.reconstructedActivity?.fields?.quantity?.value - expected.quantity) < 0.01;
        const unitMatch = predicted && predicted.reconstructedActivity?.fields?.unit?.value === expected.unit;
        const dateMatch = predicted && predicted.reconstructedActivity?.fields?.activityDate?.value === expected.date;
        const supplierMatch = predicted && predicted.reconstructedActivity?.fields?.supplier?.value === expected.supplier;
        const facilityMatch = predicted && predicted.reconstructedActivity?.fields?.facility?.value === expected.facility;
        const scopeMatch = predicted && predicted.reconstructedActivity?.fields?.scope?.value === expected.scope;
        const categoryMatch = predicted && predicted.reconstructedActivity?.fields?.category?.value === expected.category;

        if (!activityMatch && !firstWrongStage) firstWrongStage = 'ACTIVITY_CLASSIFICATION';
        if (!quantityMatch && !firstWrongStage) firstWrongStage = 'QUANTITY_EXTRACTION';
        if (!unitMatch && !firstWrongStage) firstWrongStage = 'UNIT_EXTRACTION';

        activityResults.push({
          expectedActivity: expected.activityType,
          predictedActivity: predicted?.reconstructedActivity?.fields?.activityType?.value || 'MISSING',
          activityMatch,
          expectedQuantity: expected.quantity,
          predictedQuantity: predicted?.reconstructedActivity?.fields?.quantity?.value || 0,
          quantityMatch,
          expectedUnit: expected.unit,
          predictedUnit: predicted?.reconstructedActivity?.fields?.unit?.value || 'MISSING',
          unitMatch,
          expectedDate: expected.date,
          predictedDate: predicted?.reconstructedActivity?.fields?.activityDate?.value || 'MISSING',
          dateMatch,
          expectedSupplier: expected.supplier || '',
          predictedSupplier: predicted?.reconstructedActivity?.fields?.supplier?.value || 'MISSING',
          supplierMatch,
          expectedFacility: expected.facility || '',
          predictedFacility: predicted?.reconstructedActivity?.fields?.facility?.value || 'MISSING',
          facilityMatch,
          expectedScope: expected.scope,
          predictedScope: predicted?.reconstructedActivity?.fields?.scope?.value || 0,
          scopeMatch,
          expectedCategory: expected.category,
          predictedCategory: predicted?.reconstructedActivity?.fields?.category?.value || 'MISSING',
          categoryMatch,
          evidenceCoverage: true, // TODO: check evidence
          hallucination: false,
          firstWrongStage: firstWrongStage,
        });
      }

      results.push({
        exampleId: example.id,
        expectedDocType: example.document.documentType,
        predictedDocType: classification.documentType,
        docTypeMatch: classification.documentType === example.document.documentType,
        providerLatencyMs,
        providerFailures,
        providerFinalSuccess,
        activities: activityResults,
        overallStatus: 'SUCCESS',
      });

      console.log(`  ✅ Completed in ${Date.now() - exampleStartTime}ms`);

    } catch (error) {
      const isProviderFailure = error.message.includes('503') || 
                               error.message.includes('429') || 
                               error.message.includes('timeout') ||
                               error.message.includes('ECONNRESET') ||
                               error.message.includes('SERVICE_UNAVAILABLE');

      results.push({
        exampleId: example.id,
        expectedDocType: example.document.documentType,
        predictedDocType: 'FAILED',
        docTypeMatch: false,
        providerLatencyMs,
        providerFailures,
        providerFinalSuccess,
        activities: [],
        overallStatus: isProviderFailure ? 'PROVIDER_FAILURE' : 'SEMANTIC_FAILURE',
      });

      console.log(`  ❌ ${isProviderFailure ? 'PROVIDER_FAILURE' : 'SEMANTIC_FAILURE'}: ${error.message}`);
    }

    // Small delay between examples
    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  // Summary
  console.log('\n\n=== 56-EXAMPLE E2E SUMMARY ===');
  const successful = results.filter(r => r.overallStatus === 'SUCCESS');
  const providerFailures = results.filter(r => r.overallStatus === 'PROVIDER_FAILURE');
  const semanticFailures = results.filter(r => r.overallStatus === 'SEMANTIC_FAILURE');

  console.log(`Total: ${results.length}`);
  console.log(`Successful: ${successful.length}`);
  console.log(`Provider Failures: ${providerFailures.length}`);
  console.log(`Semantic Failures: ${semanticFailures.length}`);

  // Document classification
  const docTypeCorrect = results.filter(r => r.docTypeMatch).length;
  console.log(`\nDocument Classification Accuracy: ${docTypeCorrect}/${results.length} = ${(docTypeCorrect/results.length*100).toFixed(1)}%`);

  // Activity metrics
  let totalExpected = 0;
  let totalPredicted = 0;
  let activityTP = 0;
  let quantityTP = 0;
  let unitTP = 0;
  let dateTP = 0;
  let supplierTP = 0;
  let facilityTP = 0;
  let scopeTP = 0;
  let categoryTP = 0;

  for (const r of successful) {
    for (const a of r.activities) {
      totalExpected++;
      if (a.activityMatch) activityTP++;
      if (a.quantityMatch) quantityTP++;
      if (a.unitMatch) unitTP++;
      if (a.dateMatch) dateTP++;
      if (a.supplierMatch) supplierTP++;
      if (a.facilityMatch) facilityTP++;
      if (a.scopeMatch) scopeTP++;
      if (a.categoryMatch) categoryTP++;
    }
  }

  console.log(`\nActivity Precision/Recall/F1: ${activityTP}/${totalExpected} = ${(activityTP/totalExpected*100).toFixed(1)}%`);
  console.log(`Quantity Accuracy: ${quantityTP}/${totalExpected} = ${(quantityTP/totalExpected*100).toFixed(1)}%`);
  console.log(`Unit Accuracy: ${unitTP}/${totalExpected} = ${(unitTP/totalExpected*100).toFixed(1)}%`);
  console.log(`Date Accuracy: ${dateTP}/${totalExpected} = ${(dateTP/totalExpected*100).toFixed(1)}%`);
  console.log(`Supplier Accuracy: ${supplierTP}/${totalExpected} = ${(supplierTP/totalExpected*100).toFixed(1)}%`);
  console.log(`Facility Accuracy: ${facilityTP}/${totalExpected} = ${(facilityTP/totalExpected*100).toFixed(1)}%`);
  console.log(`Scope Accuracy: ${scopeTP}/${totalExpected} = ${(scopeTP/totalExpected*100).toFixed(1)}%`);
  console.log(`Category Accuracy: ${categoryTP}/${totalExpected} = ${(categoryTP/totalExpected*100).toFixed(1)}%`);

  // First wrong stage distribution
  const stageCounts: Record<string, number> = {};
  for (const r of results) {
    if (r.firstWrongStage) {
      stageCounts[r.firstWrongStage] = (stageCounts[r.firstWrongStage] || 0) + 1;
    }
  }
  console.log('\nFirst Wrong Stage Distribution:');
  for (const [stage, count] of Object.entries(stageCounts).sort((a,b) => b[1]-a[1])) {
    console.log(`  ${stage}: ${count}`);
  }

  // Save detailed results
  const fs = require('fs');
  const path = require('path');
  const outPath = path.join(process.cwd(), 'src/services/ai/benchmark/reports', `56-e2e-${Date.now()}.json`);
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(`\nResults saved to: ${outPath}`);
}

main().catch(console.error);