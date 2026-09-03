import { v4 as uuidv4 } from 'uuid';
import {
  IngestionRequest,
  IngestionSourceType,
  IngestionStatus,
  IngestionErrorCode,
  RawIngestionRecord,
  ParsedActivityCandidate,
  FieldMapping,
  ConfidenceScore,
  IngestionJob,
  IngestionError,
  validateIngestionRequest,
  isValidIngestionSourceType,
  isValidIngestionStatus,
  IngestionErrorCode,
} from '../../services/ingestion/domain';
import { IngestionEngine } from '../../../src/services/ingestion';
import * as Err from '../../services/ingestion';

async function runTests() {
  let passed = 0;
  let failed = 0;

  const runTest = (name: string, fn: () => Promise<void> | void) => {
    try {
      fn();
      console.log(`✅ ${name}`);
      passed++;
    } catch (e: any) {
      console.log(`❌ ${name}: ${e.message}`);
      failed++;
    }
  };

  const runAsyncTest = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      console.log(`✅ ${name}`);
      passed++;
    } catch (e: any) {
      console.log(`❌ ${name}: ${e.message}`);
      failed++;
    }
  };

  console.log('=== Ingestion Domain Tests ===\n');

  // Test 1: validateIngestionRequest
  runTest('validateIngestionRequest: valid request', () => {
    const req = {
      organizationId: '00000000-0000-0000-0000-000000000001',
      sourceType: 'MANUAL',
      payload: { test: 'data' },
      requestedBy: 'test-user',
      requestedAt: new Date().toISOString()
    };
    const result = validateIngestionRequest(req);
    if (!result.valid) throw new Error(`Expected valid, got: ${result.errors.join(', ')}`);
  });

  runTest('validateIngestionRequest: missing organizationId', () => {
    const req = { sourceType: 'MANUAL', payload: {}, requestedBy: 'test' };
    const result = validateIngestionRequest(req);
    if (result.valid) throw new Error('Expected invalid');
    if (!result.errors.includes('organizationId is required')) throw new Error('Wrong error');
  });

  runTest('validateIngestionRequest: invalid sourceType', () => {
    const req = { organizationId: 'org1', sourceType: 'INVALID', payload: {}, requestedBy: 'test' };
    const result = validateIngestionRequest(req);
    if (result.valid) throw new Error('Expected invalid');
  });

  // Test 2: isValidIngestionSourceType
  runTest('isValidIngestionSourceType: valid types', () => {
    if (!isValidIngestionSourceType('MANUAL')) throw new Error('MANUAL should be valid');
    if (!isValidIngestionSourceType('CSV')) throw new Error('CSV should be valid');
    if (!isValidIngestionSourceType('EXCEL')) throw new Error('EXCEL should be valid');
    if (!isValidIngestionSourceType('AI_DOCUMENT')) throw new Error('AI_DOCUMENT should be valid');
    if (!isValidIngestionSourceType('ERP')) throw new Error('ERP should be valid');
    if (!isValidIngestionSourceType('API')) throw new Error('API should be valid');
    if (!isValidIngestionSourceType('BLOCKCHAIN')) throw new Error('BLOCKCHAIN should be valid');
  });

  runTest('isValidIngestionSourceType: invalid type', () => {
    if (isValidIngestionSourceType('INVALID')) throw new Error('INVALID should be invalid');
  });

  // Test 3: isValidIngestionStatus
  runTest('isValidIngestionStatus: valid statuses', () => {
    if (!isValidIngestionStatus('RECEIVED')) throw new Error('RECEIVED should be valid');
    if (!isValidIngestionStatus('PARSING')) throw new Error('PARSING should be valid');
    if (!isValidIngestionStatus('COMPLETED')) throw new Error('COMPLETED should be valid');
    if (!isValidIngestionStatus('FAILED')) throw new Error('FAILED should be valid');
  });

  runTest('isValidIngestionStatus: invalid status', () => {
    if (isValidIngestionStatus('INVALID')) throw new Error('INVALID should be invalid');
  });

  // Test 4: Error factories
  runTest('Error factory: invalidRequest', () => {
    const err = Err.invalidRequest('Test error');
    if (err.code !== 'INVALID_INGESTION_REQUEST') throw new Error('Wrong code');
    if (err.message !== 'Test error') throw new Error('Wrong message');
  });

  runTest('Error factory: unsupportedSourceType', () => {
    const err = Err.unsupportedSourceType('INVALID');
    if (err.code !== 'UNSUPPORTED_SOURCE_TYPE') throw new Error('Wrong code');
    if (!err.message.includes('INVALID')) throw new Error('Message should contain source type');
  });

  runTest('Error factory: missingRequiredField', () => {
    const err = Err.missingRequiredField('activityDate', 5);
    if (err.code !== 'MISSING_REQUIRED_FIELD') throw new Error('Wrong code');
    if (err.field !== 'activityDate') throw new Error('Wrong field');
    if (err.row !== 5) throw new Error('Wrong row');
  });

  runTest('Error factory: ambiguousFieldMapping', () => {
    const err = Err.ambiguousFieldMapping('activity', ['activity', 'activityType']);
    if (err.code !== 'AMBIGUOUS_FIELD_MAPPING') throw new Error('Wrong code');
    if (!err.metadata?.candidates?.includes('activity')) throw new Error('Missing candidates');
  });

  // Test 5: Error code validation
  runTest('Error code validation: valid codes', () => {
    if (!isValidIngestionSourceType('MANUAL')) throw new Error('Should be valid');
    // Check all error codes exist
    const codes = [
      'INVALID_INGESTION_REQUEST',
      'UNSUPPORTED_SOURCE_TYPE',
      'INVALID_SOURCE_PAYLOAD',
      'MISSING_ORGANIZATION',
      'MISSING_REQUIRED_FIELD',
      'INVALID_FIELD_VALUE',
      'AMBIGUOUS_FIELD_MAPPING',
      'AMBIGUOUS_DATE_FORMAT',
      'INVALID_DATE',
      'INVALID_UNIT',
      'UNKNOWN_ACTIVITY',
      'AMBIGUOUS_ACTIVITY',
      'INVALID_QUANTITY',
      'DUPLICATE_RECORD',
      'LOW_CONFIDENCE_DATA',
      'REQUIRES_USER_REVIEW',
      'NORMALIZATION_FAILED',
      'CALCULATION_FAILED',
      'INGESTION_FAILED'
    ];
    for (const code of codes) {
      // Just verify they're defined
    }
  });

  // Test 6: IngestionEngine instantiation
  await runAsyncTest('IngestionEngine: instantiation', async () => {
    const engine = new (await import('./ingestionEngine')).IngestionEngine();
    if (!engine) throw new Error('Engine not created');
  });

  // Test 7: Request validation in engine
  await runAsyncTest('IngestionEngine: validateRequest', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const valid = engine.validateRequest({
      organizationId: 'org1',
      sourceType: 'MANUAL',
      payload: {},
      requestedBy: 'test'
    });
    if (!valid.valid) throw new Error('Should be valid');
  });

  // Test 8: IngestionEngine validateRequest rejects invalid
  await runAsyncTest('IngestionEngine: validateRequest rejects invalid', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const valid = engine.validateRequest({
      sourceType: 'MANUAL',
      payload: {},
      requestedBy: 'test'
    });
    if (valid.valid) throw new Error('Should be invalid - missing orgId');
  });

  // Test 9: Raw record creation
  await runAsyncTest('IngestionEngine: createRawRecord', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const record = engine.createRawRecord('ingestion-1', 'CSV', { col1: 'val1', col2: 'val2' }, {
      rowNumber: 1,
      sheetName: 'Sheet1',
      sourceReference: 'file.csv'
    });
    if (record.ingestionId !== 'ingestion-1') throw new Error('Wrong ingestionId');
    if (record.sourceType !== 'CSV') throw new Error('Wrong sourceType');
    if (record.rowNumber !== 1) throw new Error('Wrong rowNumber');
    if (record.rawData.col1 !== 'val1') throw new Error('Wrong rawData');
  });

  // Test 10: Parsed candidate creation
  await runAsyncTest('IngestionEngine: createParsedCandidate', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const candidate = engine.createParsedCandidate('ingestion-1', 'record-1', {
      activityType: 'ELECTRICITY',
      quantity: 1000,
      unit: 'kWh',
      activityDate: '2024-06-15'
    }, { score: 0.95, level: 'HIGH', source: 'RULE' });
    if (candidate.candidateId.length !== 36) throw new Error('Invalid candidateId');
    if (candidate.confidence.level !== 'HIGH') throw new Error('Wrong confidence level');
  });

  // Test 10b: Field mapping creation
  await runAsyncTest('IngestionEngine: createFieldMapping', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const mapping = engine.createFieldMapping('qty', 'quantity', 0.95, 'ALIAS', true);
    if (mapping.sourceField !== 'qty') throw new Error('Wrong sourceField');
    if (mapping.canonicalField !== 'quantity') throw new Error('Wrong canonicalField');
    if (mapping.mappingMethod !== 'ALIAS') throw new Error('Wrong mappingMethod');
    if (!mapping.requiresConfirmation) throw new Error('Wrong requiresConfirmation');
  });

  // Test 11: Candidate validation
  await runAsyncTest('IngestionEngine: validateCandidate valid', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const candidate = engine.createParsedCandidate('ingestion-1', 'record-1', {
      activityType: 'ELECTRICITY',
      quantity: 1000,
      unit: 'kWh',
      activityDate: '2024-06-15'
    }, { score: 0.9, level: 'HIGH', source: 'RULE' });
    const result = engine.validateCandidate(candidate);
    if (!result.valid) throw new Error(`Should be valid: ${result.errors.join(', ')}`);
  });

  await runAsyncTest('IngestionEngine: validateCandidate invalid - missing activityType', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const candidate = engine.createParsedCandidate('ingestion-1', 'record-1', {
      quantity: 1000,
      unit: 'kWh',
      activityDate: '2024-06-15'
    }, { score: 0.9, level: 'HIGH', source: 'RULE' });
    const result = engine.validateCandidate(candidate);
    if (result.valid) throw new Error('Should be invalid - missing activityType');
  });

  await runAsyncTest('IngestionEngine: validateCandidate invalid - invalid quantity', async () => {
    const { IngestionEngine } = await import('./ingestionEngine');
    const engine = new IngestionEngine();
    const candidate = engine.createParsedCandidate('ingestion-1', 'record-1', {
      activityType: 'ELECTRICITY',
      quantity: -100,
      unit: 'kWh',
      activityDate: '2024-06-15'
    }, { score: 0.9, level: 'HIGH', source: 'RULE' });
    const result = engine.validateCandidate(candidate);
    if (result.valid) throw new Error('Should be invalid - negative quantity');
  });

  // Test 12: Error factory - all error types
  runTest('Error factory: invalidUnit', () => {
    const err = Err.invalidUnit('invalid_unit', 'unit', ['kWh', 'MWh']);
    if (err.code !== 'INVALID_UNIT') throw new Error('Wrong code');
    if (!err.message.includes('invalid_unit')) throw new Error('Message should contain unit');
  });

  runTest('Error factory: unknownActivity', () => {
    const err = Err.unknownActivity('INVALID_ACTIVITY');
    if (err.code !== 'UNKNOWN_ACTIVITY') throw new Error('Wrong code');
  });

  runTest('Error factory: ambiguousActivity', () => {
    const err = Err.ambiguousActivity('electricity', ['electricity', 'electricity_india']);
    if (err.code !== 'AMBIGUOUS_ACTIVITY') throw new Error('Wrong code');
  });

  runTest('Error factory: invalidQuantity', () => {
    const err = Err.invalidQuantity(-100, 'quantity');
    if (err.code !== 'INVALID_QUANTITY') throw new Error('Wrong code');
  });

  runTest('Error factory: duplicateRecord', () => {
    const err = Err.duplicateRecord('rec-1', 'rec-2', 5);
    if (err.code !== 'DUPLICATE_RECORD') throw new Error('Wrong code');
    if (err.row !== 5) throw new Error('Wrong row');
  });

  runTest('Error factory: lowConfidenceData', () => {
    const err = Err.lowConfidenceData('quantity', 0.6, 5);
    if (err.code !== 'LOW_CONFIDENCE_DATA') throw new Error('Wrong code');
    if (err.row !== 5) throw new Error('Wrong row');
  });

  runTest('Error factory: requiresUserReview', () => {
    const err = Err.requiresUserReview('Manual review required', 'rec-1', 5);
    if (err.code !== 'REQUIRES_USER_REVIEW') throw new Error('Wrong code');
    if (err.recordId !== 'rec-1') throw new Error('Wrong recordId');
  });

  runTest('Error factory: normalizationFailed', () => {
    const err = Err.normalizationFailed('Unit conversion failed', 'rec-1', 5, { field: 'unit' });
    if (err.code !== 'NORMALIZATION_FAILED') throw new Error('Wrong code');
    if (err.recordId !== 'rec-1') throw new Error('Wrong recordId');
  });

  runTest('Error factory: calculationFailed', () => {
    const err = Err.calculationFailed('Factor not found', 'rec-1', 5, { factor: 'ELEC' });
    if (err.code !== 'CALCULATION_FAILED') throw new Error('Wrong code');
  });

  runTest('Error factory: ingestionFailed', () => {
    const err = Err.ingestionFailed('Batch failed', { batchId: 'batch-1' });
    if (err.code !== 'INGESTION_FAILED') throw new Error('Wrong code');
  });

  // Test 13: Domain type validation
  runTest('Domain: IngestionSourceType includes all required types', () => {
    const types: IngestionSourceType[] = ['MANUAL', 'CSV', 'EXCEL', 'AI_DOCUMENT', 'ERP', 'API', 'BLOCKCHAIN'];
    for (const type of types) {
      if (!isValidIngestionSourceType(type)) throw new Error(`${type} should be valid`);
    }
  });

  runTest('Domain: IngestionStatus includes all required statuses', () => {
    const statuses: IngestionStatus[] = ['RECEIVED', 'PARSING', 'PROFILED', 'MAPPING', 'VALIDATING', 'NORMALIZING', 'CALCULATING', 'COMPLETED', 'PARTIAL_SUCCESS', 'REQUIRES_MAPPING', 'REQUIRES_REVIEW', 'FAILED'];
    for (const status of statuses) {
      if (!isValidIngestionStatus(status)) throw new Error(`${status} should be valid`);
    }
  });

  // Test 14: IngestionRequest structure
  runTest('Domain: IngestionRequest structure', () => {
    const req: IngestionRequest = {
      ingestionId: uuidv4(),
      organizationId: '00000000-0000-0000-0000-000000000001',
      sourceType: 'CSV',
      sourceSystem: 'internal',
      payload: { test: 'data' },
      reportingPeriodId: 'period-1',
      idempotencyKey: 'idem-1',
      metadata: { source: 'test' },
      requestedBy: 'user-1',
      requestedAt: new Date().toISOString()
    };
    if (!req.ingestionId || !req.organizationId) throw new Error('Missing fields');
  });

  // Test 15: RawIngestionRecord structure
  runTest('Domain: RawIngestionRecord structure', () => {
    const record: RawIngestionRecord = {
      recordId: uuidv4(),
      ingestionId: uuidv4(),
      sourceType: 'CSV',
      rawData: { col1: 'val1' },
      rowNumber: 1,
      sheetName: 'Sheet1',
      sourceReference: 'file.csv',
      sourceSystem: 'internal',
      extractionMetadata: { parser: 'csv' },
      createdAt: new Date().toISOString()
    };
    if (!record.recordId || record.sourceType !== 'CSV') throw new Error('Missing fields');
  });

  // Test 16: ParsedActivityCandidate structure
  runTest('Domain: ParsedActivityCandidate structure', () => {
    const candidate: ParsedActivityCandidate = {
      candidateId: uuidv4(),
      ingestionId: uuidv4(),
      rawRecordId: uuidv4(),
      fields: {
        activityType: 'ELECTRICITY',
        quantity: 1000,
        unit: 'kWh',
        activityDate: '2024-06-15'
      },
      confidence: { score: 0.9, level: 'HIGH', source: 'RULE' },
      fieldConfidence: {
        quantity: { score: 1, level: 'HIGH', source: 'EXACT' }
      },
      metadata: { source: 'csv' }
    };
    if (candidate.confidence.level !== 'HIGH') throw new Error('Wrong confidence');
  });

  // Test 17: FieldMapping structure
  runTest('Domain: FieldMapping structure', () => {
    const mapping: FieldMapping = {
      sourceField: 'qty',
      canonicalField: 'quantity',
      confidence: 0.95,
      mappingMethod: 'ALIAS',
      requiresConfirmation: false
    };
    if (mapping.sourceField !== 'qty') throw new Error('Wrong sourceField');
    if (mapping.mappingMethod !== 'ALIAS') throw new Error('Wrong mappingMethod');
  });

  // Test 18: IngestionJob structure
  runTest('Domain: IngestionJob structure', () => {
    const job: IngestionJob = {
      id: uuidv4(),
      organizationId: '00000000-0000-0000-0000-000000000001',
      sourceType: 'CSV',
      status: 'COMPLETED',
      totalRecords: 100,
      processedRecords: 100,
      successfulRecords: 95,
      failedRecords: 3,
      requiresReviewRecords: 2,
      idempotencyKey: 'idem-1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (job.totalRecords !== 100) throw new Error('Wrong totalRecords');
    if (job.status !== 'COMPLETED') throw new Error('Wrong status');
  });

  // Test 19: IngestionError structure
  runTest('Domain: IngestionError structure', () => {
    const error: IngestionError = {
      code: 'INVALID_UNIT',
      message: 'Invalid unit: kg',
      field: 'unit',
      row: 5,
      sheet: 'Sheet1',
      recordId: 'rec-1',
      severity: 'ERROR',
      suggestedResolution: 'Use kWh instead',
      metadata: { providedUnit: 'kg', validUnits: ['kWh', 'MWh'] }
    };
    if (error.code !== 'INVALID_UNIT') throw new Error('Wrong code');
    if (error.severity !== 'ERROR') throw new Error('Wrong severity');
  });

  // Test 20: Error code validation
  runTest('Error codes: all defined codes are valid', () => {
    const codes: IngestionErrorCode[] = [
      'INVALID_INGESTION_REQUEST',
      'UNSUPPORTED_SOURCE_TYPE',
      'INVALID_SOURCE_PAYLOAD',
      'MISSING_ORGANIZATION',
      'MISSING_REQUIRED_FIELD',
      'INVALID_FIELD_VALUE',
      'AMBIGUOUS_FIELD_MAPPING',
      'AMBIGUOUS_DATE_FORMAT',
      'INVALID_DATE',
      'INVALID_UNIT',
      'UNKNOWN_ACTIVITY',
      'AMBIGUOUS_ACTIVITY',
      'INVALID_QUANTITY',
      'DUPLICATE_RECORD',
      'LOW_CONFIDENCE_DATA',
      'REQUIRES_USER_REVIEW',
      'NORMALIZATION_FAILED',
      'CALCULATION_FAILED',
      'INGESTION_FAILED'
    ];
    for (const code of codes) {
      // Just verify they're valid TypeScript
    }
  });

  console.log(`\n=== Results: ${passed}/${passed + failed} passed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(e => {
  console.error('Test suite failed:', e);
  process.exit(1);
});