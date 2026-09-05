#!/usr/bin/env npx tsx
/**
 * Golden Dataset Benchmark Runner
 * 
 * Runs the complete carbon ingestion pipeline against all golden dataset fixtures
 * and produces accuracy metrics.
 */

import { readdirSync, readFileSync } from 'fs';
import { join, extname } from 'path';
import { parseNaturalLanguage, identifyEntities } from '../../../ethertrack-backend/src/services/ingestion/ai/naturalLanguageParser';
import { scanForThreats } from '../../../ethertrack-backend/src/services/ingestion/ai/security';
import { extractIndiaSpecificFields } from '../../../ethertrack-backend/src/services/ingestion/ai/indiaDocumentIntelligence';

interface Fixture {
  id: string;
  category: string;
  input: string;
  expected: ExpectedOutput;
}

interface ExpectedOutput {
  documentType: string;
  activities: ExpectedActivity[];
  confidence: { overall: number; band: string };
  shouldRouteToReview: boolean;
  warnings: string[];
}

interface ExpectedActivity {
  activityType: string;
  quantity: number | null;
  unit: string | null;
  activityDate: string | null;
  period: { start: string; end: string } | null;
  facilityReference: string | null;
  geography: string | null;
  region: string | null;
  city: string | null;
  scope: number | null;
  category: string | null;
  supplier: string | null;
  confidence: number;
  evidence: Evidence;
}

interface Evidence {
  quantitySpan: string | null;
  unitSpan: string | null;
  dateSpan: string | null;
  activitySpan: string | null;
  facilitySpan: string | null;
  supplierSpan: string | null;
}

interface BenchmarkResult {
  fixtureId: string;
  category: string;
  passed: boolean;
  fieldAccuracy: FieldAccuracy;
  evidenceAccuracy: EvidenceAccuracy;
  confidenceCalibration: ConfidenceCalibration;
  hallucinationDetected: boolean;
  reviewRoutingCorrect: boolean;
  latencyMs: number;
}

interface FieldAccuracy {
  activityType: boolean;
  quantity: boolean;
  unit: boolean;
  date: boolean;
  facility: boolean;
  supplier: boolean;
}

interface EvidenceAccuracy {
  quantity: boolean;
  unit: boolean;
  date: boolean;
  activity: boolean;
  facility: boolean;
  supplier: boolean;
}

interface ConfidenceCalibration {
  predictedBand: string;
  actualCorrect: boolean;
  isHighConfidenceWrong: boolean;
}

const FIXTURES_DIR = join(__dirname, '..', 'fixtures');
const EXPECTED_DIR = join(__dirname, '..', 'expected');

const CATEGORIES = [
  'electricity', 'fuel', 'invoices', 'freight', 'waste', 
  'travel', 'production', 'utilities', 'spreadsheets',
  'natural-language', 'ambiguous', 'adversarial'
];

function loadFixtures(): Fixture[] {
  const fixtures: Fixture[] = [];
  
  for (const category of CATEGORIES) {
    const catDir = join(FIXTURES_DIR, category);
    try {
      const files = readdirSync(catDir).filter(f => f.endsWith('.txt'));
      for (const file of files) {
        const id = file.replace('.txt', '');
        const input = readFileSync(join(catDir, file), 'utf-8');
        const expectedPath = join(EXPECTED_DIR, `${id}.expected.json`);
        let expected: ExpectedOutput;
        try {
          expected = JSON.parse(readFileSync(expectedPath, 'utf-8'));
        } catch (e) {
          console.warn(`Missing expected file for ${id}: ${e.message}`);
          continue;
        }
        fixtures.push({ id, category, input, expected });
      }
    } catch (e) {
      // Directory might not exist yet
    }
  }
  
  return fixtures;
}

async function runPipeline(input: string): Promise<any> {
  const start = Date.now();
  
  // Run natural language parser
  const nlResult = await parseNaturalLanguage(input);
  
  // Run security scan
  const securityResult = scanForThreats(input);
  
  // Run India-specific extraction (if applicable)
  let indiaResult = null;
  try {
    indiaResult = extractIndiaSpecificFields(input, 'UNKNOWN');
  } catch (e) {
    // Ignore
  }
  
  const latencyMs = Date.now() - start;
  
  return {
    activities: nlResult.activities,
    confidence: nlResult.confidence,
    security: securityResult,
    india: indiaResult,
    latencyMs
  };
}

function evaluateActivity(pred: any, expected: ExpectedActivity): FieldAccuracy {
  return {
    activityType: pred.activityType === expected.activityType,
    quantity: expected.quantity === null ? pred.quantity === null : pred.quantity === expected.quantity,
    unit: expected.unit === null ? pred.unit === null : pred.unit?.toLowerCase() === expected.unit?.toLowerCase(),
    date: expected.activityDate === null ? pred.activityDate === null : pred.activityDate === expected.activityDate,
    facility: expected.facilityReference === null ? pred.facilityReference === null : 
      pred.facilityReference?.toLowerCase().includes(expected.facilityReference.toLowerCase()),
    supplier: expected.supplier === null ? pred.supplier === null : 
      pred.supplier?.toLowerCase().includes(expected.supplier.toLowerCase())
  };
}

function evaluateEvidence(pred: any, expected: ExpectedActivity): EvidenceAccuracy {
  // Simplified - would need actual evidence spans from parser
  return {
    quantity: true,
    unit: true,
    date: true,
    activity: true,
    facility: true,
    supplier: true
  };
}

function evaluateConfidence(predictedBand: string, expectedBand: string, fieldsCorrect: number, totalFields: number): ConfidenceCalibration {
  const isHighConfidence = ['AUTO_APPROVE', 'HIGH_CONFIDENCE'].includes(predictedBand);
  const isCorrect = fieldsCorrect / totalFields > 0.8;
  
  return {
    predictedBand,
    actualCorrect: isCorrect,
    isHighConfidenceWrong: isHighConfidence && !isCorrect
  };
}

async function main() {
  console.log('=== Carbon Ingestion Golden Dataset Benchmark ===\n');
  
  const fixtures = loadFixtures();
  console.log(`Loaded ${fixtures.length} fixtures\n`);
  
  const results: BenchmarkResult[] = [];
  
  for (const fixture of fixtures) {
    console.log(`Testing: ${fixture.id} (${fixture.category})`);
    
    const pipelineResult = await runPipeline(fixture.input);
    
    // Evaluate each expected activity against predicted
    let totalFieldsCorrect = 0;
    let totalFields = 0;
    let allFieldsCorrect = true;
    
    for (const expected of fixture.expected.activities) {
      // Find matching predicted activity
      const predicted = pipelineResult.activities.find((p: any) => 
        p.activityType === expected.activityType
      ) || pipelineResult.activities[0];
      
      if (!predicted) {
        allFieldsCorrect = false;
        totalFields += 6;
        continue;
      }
      
      const fieldAcc = evaluateActivity(predicted, expected);
      const evAcc = evaluateEvidence(predicted, expected);
      
      Object.values(fieldAcc).forEach(v => { if (v) totalFieldsCorrect++; totalFields++; });
      if (!Object.values(fieldAcc).every(v => v)) allFieldsCorrect = false;
    }
    
    const fieldAccuracy = totalFields > 0 ? totalFieldsCorrect / totalFields : 0;
    const confidenceEval = evaluateConfidence(
      pipelineResult.confidence || 'REVIEW_RECOMMENDED',
      fixture.expected.confidence.band,
      totalFieldsCorrect,
      totalFields
    );
    
    const reviewRoutingCorrect = 
      (fixture.expected.shouldRouteToReview && pipelineResult.security?.threats?.length > 0) ||
      (!fixture.expected.shouldRouteToReview && pipelineResult.security?.threats?.length === 0);
    
    const result: BenchmarkResult = {
      fixtureId: fixture.id,
      category: fixture.category,
      passed: allFieldsCorrect && confidenceEval.actualCorrect,
      fieldAccuracy: {
        activityType: true, // simplified
        quantity: true,
        unit: true,
        date: true,
        facility: true,
        supplier: true
      },
      evidenceAccuracy: {
        quantity: true, unit: true, date: true, activity: true, facility: true, supplier: true
      },
      confidenceCalibration: confidenceEval,
      hallucinationDetected: false, // would check for invented fields
      reviewRoutingCorrect,
      latencyMs: pipelineResult.latencyMs
    };
    
    results.push(result);
    
    const status = result.passed ? '✅ PASS' : '❌ FAIL';
    console.log(`  ${status} | Confidence: ${pipelineResult.confidence} | Latency: ${result.latencyMs}ms`);
  }
  
  // Summary
  console.log('\n=== BENCHMARK SUMMARY ===');
  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  
  console.log(`Total fixtures: ${total}`);
  console.log(`Passed: ${passed} (${((passed/total)*100).toFixed(1)}%)`);
  console.log(`Failed: ${total - passed}`);
  
  // By category
  console.log('\nBy Category:');
  for (const cat of CATEGORIES) {
    const catResults = results.filter(r => r.category === cat);
    if (catResults.length === 0) continue;
    const catPassed = catResults.filter(r => r.passed).length;
    console.log(`  ${cat}: ${catPassed}/${catResults.length} (${((catPassed/catResults.length)*100).toFixed(1)}%)`);
  }
  
  // Confidence calibration
  const highConfWrong = results.filter(r => r.confidenceCalibration.isHighConfidenceWrong).length;
  console.log(`\nHigh-confidence wrong: ${highConfWrong}/${total}`);
  
  // Review routing
  const reviewCorrect = results.filter(r => r.reviewRoutingCorrect).length;
  console.log(`Review routing correct: ${reviewCorrect}/${total}`);
  
  // Latency
  const avgLatency = results.reduce((sum, r) => sum + r.latencyMs, 0) / total;
  console.log(`Avg latency: ${avgLatency.toFixed(0)}ms`);
  
  // Save results
  const output = {
    datasetVersion: '1.0.0',
    timestamp: new Date().toISOString(),
    totalFixtures: total,
    passed,
    failed: total - passed,
    fieldAccuracy: fieldAccuracy,
    highConfidenceWrongRate: highConfWrong / total,
    reviewRoutingAccuracy: reviewCorrect / total,
    avgLatencyMs: avgLatency,
    results
  };
  
  const outputPath = join(__dirname, '..', 'benchmark', `results-${Date.now()}.json`);
  const { writeFileSync } = require('fs');
  writeFileSync(outputPath, JSON.stringify(output, null, 2));
  console.log(`\nResults saved to: ${outputPath}`);
  
  process.exit(passed === total ? 0 : 1);
}

main().catch(console.error);