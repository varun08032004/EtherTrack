import 'dotenv/config';
import { BatchCalculationEngine } from '../../services/calculationEngine/BatchCalculationEngine';
import { CalculationRequest } from '../../services/calculationEngine/domain';
import { Decimal } from 'decimal.js';
import { CachedFactorResolutionService } from '../../services/cachedFactorResolutionService';
import { pool } from '../../db/pool.js';

interface PhaseMetrics {
  name: string;
  durationMs: number;
  subPhases?: Record<string, number>;
  details?: Record<string, any>;
}

interface BatchBenchmarkMetrics {
  datasetSize: number;
  totalDurationMs: number;
  rowsPerSecond: number;
  phases: PhaseMetrics[];
  cacheStats: { hits: number; misses: number; size: number; hitRate: number };
  dbStats: {
    factorQueries: number;
    methodologyQueries: number;
    formulaQueries: number;
    facilityQueries: number;
    calculationInserts: number;
    ledgerInserts: number;
    otherQueries: number;
  };
  peakMemoryMb: number;
  errors: string[];
}

async function measureMemory(): Promise<number> {
  if (global.gc) {
    global.gc();
  }
  const usage = process.memoryUsage();
  return Math.round(usage.heapUsed / 1024 / 1024);
}

function generateTestRequests(count: number): CalculationRequest[] {
  const activities = [
    { type: 'GRID_ELECTRICITY', scope: 2, unit: 'kWh' },
    { type: 'DIESEL_COMBUSTION', scope: 1, unit: 'L' },
    { type: 'NATURAL_GAS_COMBUSTION', scope: 1, unit: 'SCM' },
    { type: 'UPSTREAM_TRANSPORT', scope: 3, unit: 'tkm' },
    { type: 'BUSINESS_TRAVEL_AIR', scope: 3, unit: 'pkm' },
    { type: 'WASTE_DISPOSAL', scope: 3, unit: 'kg' },
    { type: 'PURCHASED_STEAM', scope: 2, unit: 'tonne' },
    { type: 'LPG_COMBUSTION', scope: 1, unit: 'kg' },
  ];
  
  const requests: CalculationRequest[] = [];
  const baseTimestamp = Date.now();
  
  for (let i = 0; i < count; i++) {
    const activity = activities[i % activities.length];
    requests.push({
      idempotencyKey: `bench-${baseTimestamp}-${i}-${Math.random().toString(36).substr(2,9)}`,
      organizationId: '00000000-0000-0000-0000-000000000001',
      facilityId: '00000000-0000-0000-0000-000000000003',
      activityType: activity.type,
      ghgpScope: activity.scope,
      ghgpCategory: activity.type === 'GRID_ELECTRICITY' ? 'PURCHASED_ELECTRICITY' : activity.type,
      quantity: new Decimal(Math.random() * 10000 + 1000),
      unit: activity.unit,
      activityDate: '2024-06-15',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
      calculationMethod: 'ACTIVITY_FACTOR',
      formulaId: 'ACTIVITY_FACTOR_V1',
      formulaVersion: '1.0.0',
      geography: 'INDIA',
      metadata: { test: true, index: i },
    });
  }
  
  return requests;
}

async function runInstrumentedBenchmark(requestCount: number): Promise<BatchBenchmarkMetrics> {
  const metrics: BatchBenchmarkMetrics = {
    datasetSize: requestCount,
    totalDurationMs: 0,
    rowsPerSecond: 0,
    phases: [],
    cacheStats: { hits: 0, misses: 0, size: 0, hitRate: 0 },
    dbStats: {
      factorQueries: 0,
      methodologyQueries: 0,
      formulaQueries: 0,
      facilityQueries: 0,
      calculationInserts: 0,
      ledgerInserts: 0,
      otherQueries: 0,
    },
    peakMemoryMb: 0,
    errors: [],
  };

  const engine = new BatchCalculationEngine();
  await engine.initialize();
  
  CachedFactorResolutionService.clearCache();
  
  const requests = generateTestRequests(requestCount);
  
  // Phase 1: Parse, validate, normalize (using engine's methods)
  const phase1Start = Date.now();
  let validationTime = 0;
  let normalizationTime = 0;
  let idempotencyTime = 0;
  let methodologyQueries = 0;
  let formulaQueries = 0;
  
  for (let i = 0; i < requests.length; i++) {
    const req = requests[i];
    
    // Validation
    const vStart = Date.now();
    const validation = validateRequest(req);
    validationTime += Date.now() - vStart;
    
    if (!validation.valid) {
      metrics.errors.push(`Validation failed: ${validation.errors.join(', ')}`);
      continue;
    }
    
    // Methodology validation (cached)
    const mStart = Date.now();
    await validateMethodologyVersion(req.methodologyId, req.methodologyVersion);
    methodologyQueries++;
    idempotencyTime += Date.now() - mStart;
    
    // Formula validation (cached)
    const fStart = Date.now();
    await validateFormula(req.formulaId, req.formulaVersion ?? '', req.calculationMethod ?? 'ACTIVITY_FACTOR');
    formulaQueries++;
    idempotencyTime += Date.now() - fStart;
    
    // Normalization - USE ENGINE'S NORMALIZEUNIT (which reuses unitService)
    const nStart = Date.now();
    const unitResult = await (engine as any).normalizeUnit(req.quantity, req.unit, req.activityType, req.ghgpScope, req.activityDate);
    req._unitResult = unitResult;
    normalizationTime += Date.now() - nStart;
    
    // Idempotency check
    const iStart = Date.now();
    await checkIdempotency(req.idempotencyKey, req.organizationId);
    idempotencyTime += Date.now() - iStart;
  }
  
  const phase1Duration = Date.now() - phase1Start;
  metrics.phases.push({
    name: 'Phase 1: Parse, Validate, Normalize',
    durationMs: phase1Duration,
    subPhases: {
      validation: validationTime,
      methodologyQueries,
      formulaQueries,
      normalization: normalizationTime,
      idempotency: idempotencyTime,
    },
    details: { requests: requests.length }
  });
  
  // Phase 2: Batch factor resolution
  const phase2Start = Date.now();
  let factorQueries = 0;
  const factorKeyMap = new Map<string, any[]>();
  
  for (const request of requests) {
    const key = generateFactorKey({
      activityType: request.activityType,
      unit: request.unit,
      geography: request.geography || 'INDIA',
      scope: request.ghgpScope,
      calculationDate: request.activityDate,
      methodologyVersion: request.methodologyVersion,
      factorCode: request.factorCode,
      factorVersionId: request.factorVersionId,
      organizationId: request.organizationId,
    });
    
    if (!factorKeyMap.has(key)) {
      factorKeyMap.set(key, []);
    }
    factorKeyMap.get(key)!.push(request);
  }
  
  for (const [key, reqs] of factorKeyMap.entries()) {
    const request = reqs[0];
    const scopeNum = typeof request.ghgpScope === 'string' ? parseInt(request.ghgpScope, 10) : request.ghgpScope;
    
    const factorResult = await CachedFactorResolutionService.resolveFactor({
      activityType: request.activityType,
      unit: request.unit,
      geography: request.geography || 'INDIA',
      scope: scopeNum as 1 | 2 | 3,
      calculationDate: request.activityDate,
      methodologyVersion: request.methodologyVersion,
      factorCode: request.factorCode,
      factorVersionId: request.factorVersionId,
      organizationId: request.organizationId,
    });
    
    factorQueries++;
    
    if (factorResult.factor) {
      for (const req of reqs) {
        req._resolvedFactor = factorResult.factor;
      }
    }
  }
  
  const phase2Duration = Date.now() - phase2Start;
  metrics.phases.push({
    name: 'Phase 2: Batch Factor Resolution',
    durationMs: phase2Duration,
    subPhases: { uniqueKeys: factorKeyMap.size, queries: factorQueries },
    details: { factorKeys: Array.from(factorKeyMap.keys()) }
  });
  metrics.dbStats.factorQueries = factorQueries;
  
  // Phase 3: Batch calculation
  const phase3Start = Date.now();
  let calcTime = 0;
  
  for (let i = 0; i < requests.length; i += 5) {
    const chunk = requests.slice(i, i + 5);
    await Promise.all(chunk.map(async (request) => {
      if (!request._resolvedFactor) return;
      
      const cStart = Date.now();
      const factor = request._resolvedFactor;
      const normalizedQuantity = request._unitResult?.normalizedQuantity || new Decimal(request.quantity.toString());
      const factorValue = factor.factorValue || new Decimal(0);
      
      const emissions = normalizedQuantity.mul(factorValue);
      
      let ghgGas = 'CO2e';
      const unitNum = factor.unitNumerator || '';
      if (unitNum.includes('CO2e')) ghgGas = 'CO2e';
      else if (unitNum === 'tCO2' || unitNum === 'kgCO2') ghgGas = 'CO2';
      else if (unitNum === 'tCH4' || unitNum === 'kgCH4') ghgGas = 'CH4';
      else if (unitNum === 'tN2O' || unitNum === 'kgN2O') ghgGas = 'N2O';
      
      const gasBreakdown = [{
        gas: ghgGas,
        value: emissions,
        unit: 'tCO2e',
        gwp: ghgGas === 'CO2' ? 1 : (ghgGas === 'CH4' ? 29.8 : (ghgGas === 'N2O' ? 273 : 1)),
        gwpBasis: 'IPCC AR6 GWP100'
      }];
      
      const provenance = {
        factor: {
          factorId: factor.factorId,
          factorVersionId: factor.factorVersionId,
          factorCode: factor.factorCode,
          factorValue: factor.factorValue,
          unitNumerator: factor.unitNumerator,
          unitDenominator: factor.unitDenominator,
          source: factor.source,
          sourceVersion: factor.sourceVersion,
          publisher: factor.publisher,
          geography: factor.geography,
          region: factor.region,
          sector: factor.sector,
          methodology: factor.methodology,
          methodologyVersion: factor.methodologyVersion,
          effectiveFrom: factor.effectiveFrom,
          effectiveTo: factor.effectiveTo,
          gwpBasis: factor.provenance?.gwpBasis || 'IPCC AR6 GWP100',
          uncertaintyPct: factor.provenance?.uncertaintyPct,
          qualityRating: factor.provenance?.qualityRating
        },
        unitConversion: request._unitResult?.unitConversion,
        methodology: {
          methodologyId: 'GHG_PROTOCOL_CORPORATE',
          methodologyVersion: '2015',
          standardBody: 'GHG_PROTOCOL',
          formulaId: 'ACTIVITY_FACTOR_V1',
          formulaVersion: '1.0.0',
          calculationMethod: 'ACTIVITY_FACTOR'
        },
        engine: {
          engineVersion: '4.0.0',
          calculationMethod: 'ACTIVITY_FACTOR',
          formulaId: 'ACTIVITY_FACTOR_V1',
          formulaVersion: '1.0.0',
        }
      };
      
      const result = {
        calculationId: '',
        status: 'SUCCESS' as const,
        calculatedValue: emissions,
        normalizedQuantity: normalizedQuantity,
        normalizedUnit: request._unitResult?.normalizedUnit || request.unit,
        co2e: emissions,
        ghgGas,
        co2eBasis: 'GWP100' as const,
        uncertaintyPct: new Decimal(factor.provenance?.uncertaintyPct || 0),
        gasBreakdown,
        allocation: { method: null, factor: new Decimal(0), basis: null },
        engineVersion: '4.0.0',
        formulaId: 'ACTIVITY_FACTOR_V1',
        formulaVersion: '1.0.0',
        calculationHash: '',
        inputHash: '',
        provenanceHash: null,
        provenance,
        warnings: [],
        errors: [],
      };
      
      request._calculationResult = result;
      calcTime += Date.now() - cStart;
    }));
  }
  
  const phase3Duration = Date.now() - phase3Start;
  metrics.phases.push({
    name: 'Phase 3: Batch Calculation',
    durationMs: phase3Duration,
    subPhases: { pureCalculation: calcTime },
    details: { concurrency: 5 }
  });
  
  // Phase 4: Batch persistence
  const phase4Start = Date.now();
  const successfulRequests = requests.filter(req => 
    req._calculationResult && req._calculationResult.status === 'SUCCESS'
  );
  
  if (successfulRequests.length > 0) {
    const { withTransaction } = await import('../../db/pool.js');
    const methodVersionCache = new Map<string, string>();
    
    await withTransaction(async (client) => {
      // Get methodology version IDs
      const uniqueMethods = new Set(successfulRequests.map(r => `${r.methodologyId}:${r.methodologyVersion}`));
      for (const key of uniqueMethods) {
        const [methodologyId, methodologyVersion] = key.split(':');
        const methodVersionResult = await client.query(
          `SELECT version_id FROM methodology_versions WHERE template_code = $1 AND version = $2`,
          [methodologyId, methodologyVersion]
        );
        methodVersionCache.set(key, methodVersionResult.rows[0]?.version_id || methodologyId);
      }
      metrics.dbStats.methodologyQueries = uniqueMethods.size;
      
      // Build multi-row INSERT
      const columns = [
        'calculation_id', 'idempotency_key', 'org_id', 'user_id', 'category_code', 'methodology_template',
        'quantity', 'unit', 'date', 'factor_code', 'factor_value', 'unit_numerator', 'unit_denominator',
        'co2e', 'ghg_scope', 'calculation_details', 'metadata', 'factor_version_id', 'methodology_version_id',
        'engine_version', 'unit_conversion_applied', 'normalized_quantity', 'normalized_unit',
        'uncertainty_pct', 'ghg_breakdown', 'allocation_method', 'allocation_factor', 'allocation_basis',
        'verification_status', 'formula_id', 'formula_version', 'calculation_hash', 'input_hash', 'activity_id',
        'ghg_gas', 'co2e_basis', 'status', 'requested_at', 'started_at', 'completed_at', 'unit_conversion'
      ];
      
      const values: any[] = [];
      const placeholders: string[] = [];
      
      successfulRequests.forEach((request, rowIndex) => {
        const result = request._calculationResult;
        if (!result || result.status !== 'SUCCESS') return;
        
        const factor = request._resolvedFactor;
        const methodKey = `${request.methodologyId}:${request.methodologyVersion}`;
        const methodologyVersionId = methodVersionCache.get(methodKey) || request.methodologyId;
        const baseParamIndex = rowIndex * 36;
        
        placeholders.push(`(
          gen_random_uuid(), $${baseParamIndex + 1}, $${baseParamIndex + 2}, $${baseParamIndex + 3}, $${baseParamIndex + 4}, $${baseParamIndex + 5},
          $${baseParamIndex + 6}, $${baseParamIndex + 7}, $${baseParamIndex + 8}, $${baseParamIndex + 9}, $${baseParamIndex + 10}, $${baseParamIndex + 11}, $${baseParamIndex + 12},
          $${baseParamIndex + 13}, $${baseParamIndex + 14}, $${baseParamIndex + 15}, $${baseParamIndex + 16}, $${baseParamIndex + 17}, $${baseParamIndex + 18},
          $${baseParamIndex + 19}, $${baseParamIndex + 20}, $${baseParamIndex + 21}, $${baseParamIndex + 22},
          $${baseParamIndex + 23}, $${baseParamIndex + 24}, $${baseParamIndex + 25}, $${baseParamIndex + 26}, $${baseParamIndex + 27},
          $${baseParamIndex + 28}, $${baseParamIndex + 29}, $${baseParamIndex + 30}, $${baseParamIndex + 31}, $${baseParamIndex + 32}, $${baseParamIndex + 33}, $${baseParamIndex + 34},
          $${baseParamIndex + 35}, 'SUCCESS', NOW(), NOW(), NOW(), $${baseParamIndex + 36}
        )`);
        
        values.push(
          request.idempotencyKey,
          request.organizationId,
          'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
          request.activityType,
          request.methodologyId,
          request.quantity.toString(),
          request.unit,
          request.activityDate,
          factor?.factorCode || request.factorCode,
          factor?.factorValue?.toString() || '0',
          factor?.unitNumerator || '',
          factor?.unitDenominator || '',
          result.calculatedValue?.toString() || '0',
          request.ghgpScope,
          JSON.stringify({ provenance: result.provenance }),
          JSON.stringify(request.metadata || {}),
          factor?.factorVersionId || null,
          methodologyVersionId,
          '4.0.0',
          request.unitConversionApplied || false,
          request.normalizedQuantity?.toString() || '0',
          request.normalizedUnit || request.unit,
          result.uncertaintyPct?.toString() || '0',
          JSON.stringify(result.gasBreakdown || []),
          result.allocation?.method || null,
          result.allocation?.factor?.toString() || null,
          result.allocation?.basis || null,
          'COMPLETED',
          result.formulaId,
          result.formulaVersion,
          result.calculationHash,
          result.inputHash,
          null,
          result.ghgGas || 'CO2',
          result.co2eBasis || 'GWP100',
          request.unitConversion ? JSON.stringify(request.unitConversion) : null
        );
      });
      
      if (values.length > 0) {
        const query = `
          INSERT INTO emission_calculations (${columns.join(', ')})
          VALUES ${placeholders.join(', ')}
          RETURNING calculation_id, idempotency_key
        `;
        
        const insertResult = await client.query(query, values);
        metrics.dbStats.calculationInserts = insertResult.rows.length;
        
        const idMap = new Map(insertResult.rows.map(r => [r.idempotency_key, r.calculation_id]));
        for (const request of successfulRequests) {
          const result = request._calculationResult;
          if (result) {
            result.calculationId = idMap.get(request.idempotencyKey) || null;
          }
        }
      }
    });
  }
  
  const phase4Duration = Date.now() - phase4Start;
  metrics.phases.push({
    name: 'Phase 4: Batch Persistence (emission_calculations)',
    durationMs: phase4Duration,
    subPhases: { successfulRows: successfulRequests.length },
    details: { methodologyQueries: metrics.dbStats.methodologyQueries }
  });
  
  // Phase 5: Batch GHG Ledger
  const phase5Start = Date.now();
  
  if (successfulRequests.length > 0) {
    // Pre-fetch facility IDs
    const facilityIds = new Map<string, string | null>();
    const uniqueFacilities = new Set(
      successfulRequests
        .filter(r => r.facilityId)
        .map(r => `${r.organizationId}:${r.facilityId}`)
    );
    
    for (const key of uniqueFacilities) {
      const [orgId, facilityName] = key.split(':');
      const { rows } = await pool.query(
        `SELECT facility_id FROM facilities WHERE org_id = $1 AND name = $2 AND is_active = true LIMIT 1`,
        [orgId, facilityName]
      );
      facilityIds.set(key, rows[0]?.facility_id || null);
    }
    metrics.dbStats.facilityQueries = uniqueFacilities.size;
    
    // Prepare batch inputs
    const ledgerInputs = successfulRequests.map(request => {
      const result = request._calculationResult;
      const factor = request._resolvedFactor;
      const calculationId = result.calculationId;
      const facilityKey = request.facilityId ? `${request.organizationId}:${request.facilityId}` : null;
      const facilityId = facilityKey ? facilityIds.get(facilityKey) || null : null;
      
      return {
        calculationId,
        organizationId: request.organizationId,
        facilityId,
        sourceType: 'API' as const,
        sourceJobId: request.metadata?.fileImportJobId,
        sourceRowNumber: request.metadata?.rowNumber,
        reportingPeriodId: request.reportingPeriodId,
        activityDate: request.activityDate,
        ghgScope: request.ghgpScope,
        scope3Category: request.ghgpScope === 3 ? request.activityType : undefined,
        canonicalActivityType: result.activityType || request.activityType,
        emissionCategory: request.methodologyTemplate || 'UNKNOWN',
        geography: request.geography || 'GLOBAL',
        originalQuantity: new Decimal(request.quantity.toString()),
        originalUnit: request.unit,
        normalizedQuantity: result.normalizedQuantity,
        normalizedUnit: result.normalizedUnit,
        unitConversion: result.unitConversion,
        factorId: factor.factorId || factor.factorVersionId,
        factorVersionId: factor.factorVersionId,
        factorCode: factor.factorCode,
        factorValue: factor.factorValue,
        factorUnitNumerator: factor.unitNumerator,
        factorUnitDenominator: factor.unitDenominator,
        factorGeography: factor.geography,
        factorMethodology: factor.methodology || 'GHG_PROTOCOL_CORPORATE',
        factorEffectiveFrom: factor.effectiveFrom,
        factorSource: factor.source,
        factorGwpBasis: factor.gwpBasis || 'GWP100',
        factorUncertaintyPct: result.uncertaintyPct,
        calculationMethod: request.calculationMethod,
        engineVersion: result.engineVersion,
        formulaId: result.formulaId,
        formulaVersion: result.formulaVersion,
        co2e: result.calculatedValue,
        ghgGas: result.ghgGas,
        co2eBasis: result.co2eBasis,
        uncertaintyPct: result.uncertaintyPct,
        gasBreakdown: result.gasBreakdown,
        allocationMethod: result.allocation?.method,
        allocationFactor: result.allocation?.factor,
        allocationBasis: result.allocation?.basis,
        calculationHash: result.calculationHash,
        inputHash: result.inputHash,
        provenanceHash: result.provenanceHash,
        calculationDetails: { provenance: result.provenance, ...request.metadata },
        state: 'POSTED' as const,
        postedBy: request.userId
      };
    });
    
    // Use the batchPostCalculations from GHGLedgerService
    const { GHGLedgerService } = await import('../../services/ghgLedgerService');
    await GHGLedgerService.batchPostCalculations(ledgerInputs);
    metrics.dbStats.ledgerInserts = ledgerInputs.length;
  }
  
  const phase5Duration = Date.now() - phase5Start;
  metrics.phases.push({
    name: 'Phase 5: Batch GHG Ledger',
    durationMs: phase5Duration,
    subPhases: { successfulRows: successfulRequests.length, facilityQueries: metrics.dbStats.facilityQueries },
    details: {}
  });
  
  metrics.totalDurationMs = phase1Duration + phase2Duration + phase3Duration + phase4Duration + phase5Duration;
  metrics.rowsPerSecond = requestCount / (metrics.totalDurationMs / 1000);
  metrics.cacheStats = CachedFactorResolutionService.getStats();
  metrics.peakMemoryMb = await measureMemory();
  
  return metrics;
}

function validateRequest(request: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!request.organizationId) errors.push('Organization ID is required');
  if (!request.activityType) errors.push('Activity type is required');
  if (!request.quantity || request.quantity.lte(0)) errors.push('Quantity must be positive');
  if (!request.unit) errors.push('Unit is required');
  if (!request.activityDate) errors.push('Activity date is required');
  if (!request.ghgpScope || ![1, 2, 3].includes(request.ghgpScope)) errors.push('GHG scope must be 1, 2, or 3');
  if (!request.methodologyId) errors.push('Methodology ID is required');
  if (!request.methodologyVersion) errors.push('Methodology version is required');
  if (!request.calculationMethod) errors.push('Calculation method is required');
  if (!request.formulaId) errors.push('Formula ID is required');
  if (!request.formulaVersion) errors.push('Formula version is required');
  if (!request.idempotencyKey) errors.push('Idempotency key is required');
  return { valid: errors.length === 0, errors };
}

async function validateMethodologyVersion(methodologyId: string, methodologyVersion: string): Promise<any> {
  const { safeQuery } = await import('../../db/pool.js');
  const { rows } = await safeQuery(
    `SELECT mv.version_id, mv.version, mv.is_active, mv.effective_from, mv.effective_to
     FROM methodology_versions mv
     JOIN methodology_templates mt ON mv.template_code = mt.template_code
     WHERE mt.template_code = $1 AND mv.version = $2`,
    [methodologyId, methodologyVersion]
  );
  return { valid: rows.length > 0 };
}

async function validateFormula(formulaId: string, formulaVersion: string, calculationMethod: string): Promise<any> {
  const { safeQuery } = await import('../../db/pool.js');
  const { rows } = await safeQuery(
    `SELECT formula_id, formula_version, calculation_method, supported_gases, is_active
     FROM calculation_formulas
     WHERE formula_id = $1 AND formula_version = $2`,
    [formulaId, formulaVersion]
  );
  return { valid: rows.length > 0 };
}

async function checkIdempotency(idempotencyKey: string, organizationId: string): Promise<string | null> {
  const { safeQuery } = await import('../../db/pool.js');
  const { rows } = await safeQuery(
    `SELECT calculation_id FROM emission_calculations WHERE idempotency_key = $1 AND org_id = $2`,
    [idempotencyKey, organizationId]
  );
  return rows.length > 0 ? rows[0].calculation_id : null;
}

function generateFactorKey(input: any): string {
  const keyParts = [
    input.activityType,
    input.geography,
    input.sector || '',
    input.scope.toString(),
    input.calculationDate,
    input.methodologyVersion || '',
    input.unit,
    input.factorCode || '',
    input.factorVersionId || '',
    input.organizationId || ''
  ];
  return keyParts.join('|');
}

async function main() {
  console.log('=== INSTRUMENTED BATCH BENCHMARK (Fixed) ===');
  console.log('Testing 1000 rows...\n');
  
  const requestCount = 1000;
  
  // Run 3 times
  const runs: BatchBenchmarkMetrics[] = [];
  
  for (let run = 1; run <= 3; run++) {
    console.log(`\n--- Run ${run} ---`);
    const metrics = await runInstrumentedBenchmark(requestCount);
    runs.push(metrics);
    
    console.log(`Total: ${metrics.totalDurationMs} ms`);
    console.log(`Rows/sec: ${metrics.rowsPerSecond.toFixed(2)}`);
    metrics.phases.forEach(p => {
      console.log(`  ${p.name}: ${p.durationMs} ms (${(p.durationMs / metrics.totalDurationMs * 100).toFixed(1)}%)`);
      if (p.subPhases) {
        Object.entries(p.subPhases).forEach(([k, v]) => console.log(`    ${k}: ${v} ms`));
      }
    });
    console.log(`Cache: ${metrics.cacheStats.hits} hits, ${metrics.cacheStats.misses} misses, ${(metrics.cacheStats.hitRate * 100).toFixed(1)}% hit rate`);
    console.log(`DB Stats:`, metrics.dbStats);
  }
  
  // Calculate averages
  console.log('\n=== AVERAGES (3 runs) ===');
  const avgTotal = runs.reduce((a, b) => a + b.totalDurationMs, 0) / runs.length;
  const avgRps = runs.reduce((a, b) => a + b.rowsPerSecond, 0) / runs.length;
  
  console.log(`Avg Total: ${avgTotal.toFixed(0)} ms`);
  console.log(`Avg Rows/sec: ${avgRps.toFixed(2)}`);
  
  // Phase averages
  const phaseNames = runs[0].phases.map(p => p.name);
  for (const phaseName of phaseNames) {
    const avgPhase = runs.reduce((a, b) => a + b.phases.find(p => p.name === phaseName)!.durationMs, 0) / runs.length;
    console.log(`  ${phaseName}: ${avgPhase.toFixed(0)} ms (${(avgPhase / avgTotal * 100).toFixed(1)}%)`);
  }
  
  // DB Stats averages
  const dbStatsAvg = {
    factorQueries: runs.reduce((a, b) => a + b.dbStats.factorQueries, 0) / runs.length,
    methodologyQueries: runs.reduce((a, b) => a + b.dbStats.methodologyQueries, 0) / runs.length,
    formulaQueries: runs.reduce((a, b) => a + b.dbStats.formulaQueries, 0) / runs.length,
    facilityQueries: runs.reduce((a, b) => a + b.dbStats.facilityQueries, 0) / runs.length,
    calculationInserts: runs.reduce((a, b) => a + b.dbStats.calculationInserts, 0) / runs.length,
    ledgerInserts: runs.reduce((a, b) => a + b.dbStats.ledgerInserts, 0) / runs.length,
  };
  console.log('\nDB Stats (avg):', dbStatsAvg);
  
  await pool.end();
  process.exit(0);
}

main().catch(async (e) => {
  console.error('Benchmark failed:', e);
  await pool.end();
  process.exit(1);
});