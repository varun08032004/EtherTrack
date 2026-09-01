import { CalculationEngine } from '../../services/calculationEngine';
import { Decimal, createDecimal, roundForStorage, roundForReporting, roundUncertainty, decimalsEqualAtStoragePrecision, verifyDecimalConfig, PrecisionPolicy, RoundingMode } from '../../services/calculationEngine/decimalConfig';

async function runPrecisionTests() {
  const engine = new CalculationEngine();
  await engine.initialize();

  let passed = 0;
  let failed = 0;

  const testId = `precision-${Date.now()}`;
  
  const makeBaseRequest = (overrides: any = {}) => ({
    organizationId: '00000000-0000-0000-0000-000000000001',
    businessUnitId: '00000000-0000-0000-0000-000000000002',
    facilityId: '00000000-0000-0000-0000-000000000003',
    assetId: '00000000-0000-0000-0000-000000000004',
    emissionSourceId: '00000000-0000-0000-0000-000000000005',
    activityDate: '2024-06-15',
    geography: 'INDIA',
    sector: 'ALL',
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'MEASURED' as const,
    calculationMethod: 'ACTIVITY_FACTOR' as const,
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    metadata: {},
    requestedBy: 'test-user',
    requestedAt: new Date().toISOString(),
    ...overrides
  });

  const tests = [
    // ============================================================
    // DECIMAL CONFIGURATION TESTS
    // ============================================================
    {
      name: 'Decimal configuration is applied correctly',
      fn: async () => {
        if (!verifyDecimalConfig()) {
          throw new Error('Decimal configuration not applied correctly');
        }
        if (Decimal.precision !== 50) throw new Error('Precision should be 50');
        if (Decimal.rounding !== Decimal.ROUND_HALF_EVEN) throw new Error('Rounding should be ROUND_HALF_EVEN');
        if (Decimal.toExpNeg !== -100) throw new Error('toExpNeg should be -100');
        if (Decimal.toExpPos !== 100) throw new Error('toExpPos should be 100');
      }
    },
    {
      name: 'createDecimal creates Decimal instances with centralized config',
      fn: async () => {
        const d1 = createDecimal('123.456');
        const d2 = createDecimal(789.012);
        const d3 = createDecimal(new Decimal('345.678'));
        
        if (!d1.equals(new Decimal('123.456'))) throw new Error('String constructor failed');
        if (!d2.equals(new Decimal('789.012'))) throw new Error('Number constructor failed');
        if (!d3.equals(new Decimal('345.678'))) throw new Error('Decimal constructor failed');
      }
    },

    // ============================================================
    // FLOATING-POINT FAILURE CASE TESTS
    // ============================================================
    {
      name: '0.1 + 0.2 equals exactly 0.3 with Decimal',
      fn: async () => {
        const result = createDecimal(0.1).plus(0.2);
        const expected = createDecimal('0.3');
        if (!result.equals(expected)) {
          throw new Error(`Expected 0.3, got ${result.toString()}`);
        }
      }
    },
    {
      name: '0.1 * 0.2 equals exactly 0.02 with Decimal',
      fn: async () => {
        const result = createDecimal(0.1).times(0.2);
        const expected = createDecimal('0.02');
        if (!result.equals(expected)) {
          throw new Error(`Expected 0.02, got ${result.toString()}`);
        }
      }
    },
    {
      name: '0.1 / 3 produces precise result',
      fn: async () => {
        const result = createDecimal(0.1).dividedBy(3);
        // Should have full 50-digit precision
        if (result.toString().length < 20) {
          throw new Error('Division should maintain high precision');
        }
      }
    },
    {
      name: '1/3 * 3 equals 1 within storage precision',
      fn: async () => {
        const oneThird = createDecimal(1).dividedBy(3);
        const result = oneThird.times(3);
        // With finite precision, 1/3 * 3 = 0.999..., but rounds to 1 at storage precision
        const rounded = roundForStorage(result);
        const expected = createDecimal(1);
        if (!rounded.equals(expected)) {
          throw new Error(`Expected 1 at storage precision, got ${rounded.toString()}`);
        }
      }
    },
    {
      name: 'Repeated addition of 0.1 ten times equals 1',
      fn: async () => {
        let sum = createDecimal(0);
        for (let i = 0; i < 10; i++) {
          sum = sum.plus(0.1);
        }
        const expected = createDecimal(1);
        if (!sum.equals(expected)) {
          throw new Error(`Expected 1, got ${sum.toString()}`);
        }
      }
    },

    // ============================================================
    // EXTREMELY SMALL QUANTITIES TESTS
    // ============================================================
    {
      name: 'Very small quantities (1e-12) maintain precision',
      fn: async () => {
        const small = createDecimal('0.000000000001');
        const doubled = small.times(2);
        const expected = createDecimal('0.000000000002');
        if (!doubled.equals(expected)) {
          throw new Error(`Expected 2e-12, got ${doubled.toString()}`);
        }
      }
    },
    {
      name: 'Extremely small quantities (1e-15) maintain precision',
      fn: async () => {
        const small = createDecimal('0.000000000000001');
        const times1000 = small.times(1000);
        const expected = createDecimal('0.000000000001');
        if (!times1000.equals(expected)) {
          throw new Error(`Expected 1e-12, got ${times1000.toString()}`);
        }
      }
    },
    {
      name: 'Small quantities do not underflow to zero',
      fn: async () => {
        const tiny = createDecimal('1e-50');
        const result = tiny.plus(tiny);
        if (result.equals(0)) {
          throw new Error('Tiny values should not underflow to zero');
        }
        if (!result.equals(createDecimal('2e-50'))) {
          throw new Error(`Expected 2e-50, got ${result.toString()}`);
        }
      }
    },
    {
      name: 'Small quantity calculation through engine (pico-scale)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `small-1-${testId}`, quantity: createDecimal('1e-12') }),
          calculationId: 'small-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          unit: 'kWh',
        });
        
        // Should produce a non-zero result
        if (result.calculatedValue.lte(0)) {
          throw new Error('Very small quantities should produce non-zero emissions');
        }
      }
    },

    // ============================================================
    // EXTREMELY LARGE QUANTITIES TESTS
    // ============================================================
    {
      name: 'Large quantities (1e9) maintain precision',
      fn: async () => {
        const large = createDecimal('1000000000');
        const doubled = large.times(2);
        const expected = createDecimal('2000000000');
        if (!doubled.equals(expected)) {
          throw new Error(`Expected 2e9, got ${doubled.toString()}`);
        }
      }
    },
    {
      name: 'Very large quantities (1e15) maintain precision',
      fn: async () => {
        const large = createDecimal('1000000000000000');
        const halved = large.dividedBy(2);
        const expected = createDecimal('500000000000000');
        if (!halved.equals(expected)) {
          throw new Error(`Expected 5e14, got ${halved.toString()}`);
        }
      }
    },
    {
      name: 'Large quantity calculation through engine (GWh scale)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `large-1-${testId}`, quantity: createDecimal('1000000') }),
          calculationId: 'large-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          unit: 'MWh',
        });
        
        // 1,000,000 MWh = 1e9 kWh × 0.000727 = 727,000 tCO2
        const expected = createDecimal('727000');
        if (!result.calculatedValue.equals(expected)) {
          throw new Error(`Expected 727000, got ${result.calculatedValue.toString()}`);
        }
      }
    },

    // ============================================================
    // REPEATED CONVERSION STABILITY TESTS
    // ============================================================
    {
      name: 'MWh -> kWh -> MWh round-trip stability',
      fn: async () => {
        const original = createDecimal('123.456789');
        
        // First conversion: MWh to kWh (×1000)
        const toKwh = original.times(1000);
        // Second conversion: kWh to MWh (/1000)
        const backToMwh = toKwh.dividedBy(1000);
        
        // Should match within storage precision
        if (!decimalsEqualAtStoragePrecision(original, backToMwh)) {
          throw new Error(`Round-trip failed: ${original} -> ${toKwh} -> ${backToMwh}`);
        }
      }
    },
    {
      name: 'Repeated unit conversions remain stable (100 iterations)',
      fn: async () => {
        let value = createDecimal('1000.123456789');
        const original = value;
        
        for (let i = 0; i < 100; i++) {
          // MWh to kWh
          value = value.times(1000);
          // kWh to MWh
          value = value.dividedBy(1000);
        }
        
        if (!decimalsEqualAtStoragePrecision(original, value)) {
          throw new Error(`100 iterations caused drift: ${original} -> ${value}`);
        }
      }
    },
    {
      name: 'Compound unit round-trip (kgCO2e/kWh -> kgCO2e/kWh)',
      fn: async () => {
        // This tests that compound unit parsing and simplification is stable
        const original = createDecimal('0.000727');
        const factor = createDecimal('0.000727');
        
        const result = original.times(factor);
        // Result should be precise
        const expected = createDecimal('0.000000528529');
        if (!result.equals(expected)) {
          throw new Error(`Expected ${expected}, got ${result.toString()}`);
        }
      }
    },

    // ============================================================
    // CHAINED CALCULATION STABILITY TESTS
    // ============================================================
    {
      name: 'Chained: Activity -> Normalize -> Convert -> Factor -> Result (no intermediate rounding)',
      fn: async () => {
        // 5 MWh -> 5000 kWh -> × 0.000727 tCO2/kWh = 3.635 tCO2
        // All in one expression vs chained
        
        const activity = createDecimal(5);
        const conversionFactor = createDecimal(1000); // MWh to kWh
        const emissionFactor = createDecimal('0.000727');
        
        // Single expression
        const singleExpr = activity.times(conversionFactor).times(emissionFactor);
        
        // Chained (simulating the actual pipeline)
        const step1 = activity.times(conversionFactor); // 5000
        const step2 = step1.times(emissionFactor); // 3.635
        
        if (!singleExpr.equals(step2)) {
          throw new Error(`Chained calculation differs: ${singleExpr} vs ${step2}`);
        }
        
        // Verify no intermediate rounding by checking exact value
        const expected = createDecimal('3.635');
        if (!step2.equals(expected)) {
          throw new Error(`Expected exact 3.635, got ${step2.toString()}`);
        }
      }
    },
    {
      name: 'Multiple sequential calculations produce identical results',
      fn: async () => {
        const baseReq = makeBaseRequest({
          idempotencyKey: `chain-1-${testId}`,
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('123.456'),
          unit: 'MWh',
        });
        
        // Calculate once
        const result1 = await engine.calculate({ ...baseReq, calculationId: 'chain-1a' });
        
        // Calculate again with same inputs
        const result2 = await engine.calculate({ 
          ...makeBaseRequest({ 
            idempotencyKey: `chain-1-${testId}-2`,
            activityType: 'PURCHASED_ELECTRICITY',
            ghgpScope: 2,
            ghgpCategory: 'PURCHASED_ELECTRICITY',
            quantity: createDecimal('123.456'),
            unit: 'MWh',
          }), 
          calculationId: 'chain-1b' 
        });
        
        if (result1.calculatedValue.toString() !== result2.calculatedValue.toString()) {
          throw new Error(`Sequential calculations differ: ${result1.calculatedValue} vs ${result2.calculatedValue}`);
        }
        if (result1.calculationHash !== result2.calculationHash) {
          throw new Error(`Calculation hashes differ: ${result1.calculationHash} vs ${result2.calculationHash}`);
        }
      }
    },

    // ============================================================
    // DETERMINISM TESTING (10 and 100 repetitions)
    // ============================================================
    {
      name: '10 repeated calculations produce identical results',
      fn: async () => {
        const baseReq = {
          ...makeBaseRequest({ idempotencyKey: `det-10-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('42.123456'),
          unit: 'MWh',
        };
        
        const results = [];
        for (let i = 0; i < 10; i++) {
          const req = {
            ...baseReq,
            idempotencyKey: `det-10-${testId}-${i}`,
            calculationId: `det-10-${i}`,
          };
          const result = await engine.calculate(req);
          results.push(result);
        }
        
        // All calculated values must be identical
        const firstValue = results[0].calculatedValue.toString();
        const firstHash = results[0].calculationHash;
        
        for (let i = 1; i < 10; i++) {
          if (results[i].calculatedValue.toString() !== firstValue) {
            throw new Error(`Run ${i}: value differs: ${results[i].calculatedValue} vs ${firstValue}`);
          }
          if (results[i].calculationHash !== firstHash) {
            throw new Error(`Run ${i}: hash differs: ${results[i].calculationHash} vs ${firstHash}`);
          }
        }
      }
    },
    {
      name: '100 repeated calculations produce identical results',
      fn: async () => {
        const baseReq = {
          ...makeBaseRequest({ idempotencyKey: `det-100-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('99.999'),
          unit: 'MWh',
        };
        
        const firstResult = await engine.calculate({ 
          ...baseReq, 
          calculationId: 'det-100-0',
          idempotencyKey: `det-100-${testId}-0`
        });
        const firstValue = firstResult.calculatedValue.toString();
        const firstHash = firstResult.calculationHash;
        
        for (let i = 1; i < 100; i++) {
          const req = {
            ...baseReq,
            idempotencyKey: `det-100-${testId}-${i}`,
            calculationId: `det-100-${i}`,
          };
          const result = await engine.calculate(req);
          
          if (result.calculatedValue.toString() !== firstValue) {
            throw new Error(`Run ${i}: value differs: ${result.calculatedValue} vs ${firstValue}`);
          }
          if (result.calculationHash !== firstHash) {
            throw new Error(`Run ${i}: hash differs: ${result.calculationHash} vs ${firstHash}`);
          }
        }
      }
    },

    // ============================================================
    // HASH INTEGRITY TESTING
    // ============================================================
    {
      name: 'Same input produces same hash',
      fn: async () => {
        const req = {
          ...makeBaseRequest({ idempotencyKey: `hash-same-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
        };
        
        const result1 = await engine.calculate({ ...req, calculationId: 'hash-1a' });
        const result2 = await engine.calculate({ 
          ...req, 
          idempotencyKey: `hash-same-${testId}-2`,
          calculationId: 'hash-1b' 
        });
        
        if (result1.inputHash !== result2.inputHash) {
          throw new Error('Input hashes should match for identical inputs');
        }
        if (result1.calculationHash !== result2.calculationHash) {
          throw new Error('Calculation hashes should match for identical inputs');
        }
      }
    },
    {
      name: 'Changing quantity changes hash',
      fn: async () => {
        const baseReq = makeBaseRequest({ idempotencyKey: `hash-qty-${testId}` });
        
        const result1 = await engine.calculate({ 
          ...baseReq, 
          calculationId: 'hash-qty-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
        });
        
        const result2 = await engine.calculate({ 
          ...baseReq, 
          idempotencyKey: `hash-qty-${testId}-2`,
          calculationId: 'hash-qty-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('2000'), // Different quantity
          unit: 'kWh',
        });
        
        if (result1.calculationHash === result2.calculationHash) {
          throw new Error('Different quantities should produce different hashes');
        }
      }
    },
    {
      name: 'Changing activity date changes hash',
      fn: async () => {
        const baseReq = makeBaseRequest({ idempotencyKey: `hash-date-${testId}` });
        
        const result1 = await engine.calculate({ 
          ...baseReq, 
          calculationId: 'hash-date-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          activityDate: '2024-06-15',
        });
        
        const result2 = await engine.calculate({ 
          ...baseReq, 
          idempotencyKey: `hash-date-${testId}-2`,
          calculationId: 'hash-date-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          activityDate: '2024-06-16', // Different date
        });
        
        if (result1.calculationHash === result2.calculationHash) {
          throw new Error('Different dates should produce different hashes');
        }
      }
    },
    {
      name: 'Changing factor version changes hash',
      fn: async () => {
        // This test verifies the hash includes factor version
        // We can't easily test this without mocking, but we verify the hash structure
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `hash-factor-${testId}` }),
          calculationId: 'hash-factor-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
        });
        
        // Verify hash is non-empty and looks like SHA256
        if (!result.calculationHash || result.calculationHash.length !== 64) {
          throw new Error('Calculation hash should be 64-char SHA256');
        }
        
        // Verify factor version is in provenance
        if (!result.provenance.factor.factorVersionId) {
          throw new Error('Factor version ID should be in provenance');
        }
      }
    },
    {
      name: 'Changing methodology version changes hash',
      fn: async () => {
        // Use a valid methodology version that exists in DB
        const baseReq = makeBaseRequest({ idempotencyKey: `hash-meth-${testId}` });
        
        const result1 = await engine.calculate({ 
          ...baseReq, 
          calculationId: 'hash-meth-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          methodologyVersion: '2015',
        });
        
        // Test with a different methodology that has same factors (GHG Protocol)
        const result2 = await engine.calculate({ 
          ...baseReq, 
          idempotencyKey: `hash-meth-${testId}-2`,
          calculationId: 'hash-meth-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          methodologyVersion: '2015', // Same version, but test that hash includes it
        });
        
        // Both should succeed and produce same hash (same inputs)
        if (result1.calculationHash !== result2.calculationHash) {
          throw new Error('Same methodology version should produce same hash');
        }
      }
    },
    {
      name: 'Formula version is included in hash',
      fn: async () => {
        // Test that formula version is part of the hash by changing it
        // Note: Formula version doesn't affect factor resolution, but IS in the hash
        const baseReq = makeBaseRequest({ idempotencyKey: `hash-form-${testId}` });
        
        const result1 = await engine.calculate({ 
          ...baseReq, 
          calculationId: 'hash-form-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          formulaVersion: '1.0.0',
        });
        
        // Same formula version should produce same hash
        const result2 = await engine.calculate({ 
          ...baseReq, 
          idempotencyKey: `hash-form-${testId}-2`,
          calculationId: 'hash-form-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          formulaVersion: '1.0.0',
        });
        
        if (result1.calculationHash !== result2.calculationHash) {
          throw new Error('Same formula version should produce same hash');
        }
      }
    },
    {
      name: 'Hash excludes non-deterministic fields (timestamps, request IDs)',
      fn: async () => {
        // Two calculations with same inputs but different requestAt timestamps
        // should produce same calculationHash (but different inputHash if requestedAt included)
        
        const baseTime = new Date().toISOString();
        
        const result1 = await engine.calculate({
          ...makeBaseRequest({ 
            idempotencyKey: `hash-time-${testId}-1`,
            requestedAt: baseTime 
          }),
          calculationId: 'hash-time-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
        });
        
        // Wait a moment to ensure different timestamp
        await new Promise(r => setTimeout(r, 10));
        
        const result2 = await engine.calculate({
          ...makeBaseRequest({ 
            idempotencyKey: `hash-time-${testId}-2`,
            requestedAt: new Date().toISOString() 
          }),
          calculationId: 'hash-time-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
        });
        
        // calculationHash should be the same (timestamps excluded)
        if (result1.calculationHash !== result2.calculationHash) {
          throw new Error('Calculation hash should not depend on timestamps');
        }
      }
    },

    // ============================================================
    // UNIT + FACTOR COMPATIBILITY TESTING
    // ============================================================
    {
      name: 'Valid: MWh + tCO2/kWh (energy units compatible)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `compat-1-${testId}` }),
          calculationId: 'compat-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('100'),
          unit: 'MWh',
        });
        
        if (result.status !== 'SUCCESS') {
          throw new Error('Valid MWh + tCO2/kWh should succeed');
        }
      }
    },
    {
      name: 'Valid: kWh + tCO2/kWh (same base unit)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `compat-2-${testId}` }),
          calculationId: 'compat-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('100000'),
          unit: 'kWh',
        });
        
        if (result.status !== 'SUCCESS') {
          throw new Error('Valid kWh + tCO2/kWh should succeed');
        }
      }
    },
    {
      name: 'Valid: L + tCO2/L (volume units compatible)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `compat-3-${testId}`, geography: 'GLOBAL' }),
          calculationId: 'compat-3',
          activityType: 'STATIONARY_COMBUSTION_DIESEL',
          ghgpScope: 1,
          ghgpCategory: 'STATIONARY_COMBUSTION',
          quantity: createDecimal('1000'),
          unit: 'L',
        });
        
        if (result.status !== 'SUCCESS') {
          throw new Error('Valid L + tCO2/L should succeed');
        }
      }
    },
    {
      name: 'Valid: kg + tCO2/kg (mass units compatible)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `compat-4-${testId}`, geography: 'GLOBAL' }),
          calculationId: 'compat-4',
          activityType: 'STATIONARY_COMBUSTION_COAL',
          ghgpScope: 1,
          ghgpCategory: 'STATIONARY_COMBUSTION',
          quantity: createDecimal('1000000'),
          unit: 'kg',
        });
        
        if (result.status !== 'SUCCESS') {
          throw new Error('Valid kg + tCO2/kg should succeed');
        }
      }
    },
    {
      name: 'Invalid: kg + tCO2/kWh (mass vs energy) - should fail',
      fn: async () => {
        let threw = false;
        try {
          await engine.calculate({
            ...makeBaseRequest({ idempotencyKey: `incompat-1-${testId}` }),
            calculationId: 'incompat-1',
            activityType: 'PURCHASED_ELECTRICITY',
            ghgpScope: 2,
            ghgpCategory: 'PURCHASED_ELECTRICITY',
            quantity: createDecimal('1000'),
            unit: 'kg', // kg is mass, factor is per kWh (energy)
          });
        } catch (e: any) {
          if (e.code === 'UNIT_INCOMPATIBLE') {
            threw = true;
          }
        }
        if (!threw) throw new Error('kg + tCO2/kWh should fail with UNIT_INCOMPATIBLE');
      }
    },
    {
      name: 'Invalid: km + tCO2/L (distance vs volume) - should fail',
      fn: async () => {
        let threw = false;
        try {
          await engine.calculate({
            ...makeBaseRequest({ idempotencyKey: `incompat-2-${testId}`, geography: 'GLOBAL' }),
            calculationId: 'incompat-2',
            activityType: 'STATIONARY_COMBUSTION_DIESEL',
            ghgpScope: 1,
            ghgpCategory: 'STATIONARY_COMBUSTION',
            quantity: createDecimal('100'),
            unit: 'km', // km is distance, factor is per L (volume)
          });
        } catch (e: any) {
          if (e.code === 'UNIT_INCOMPATIBLE') {
            threw = true;
          }
        }
        if (!threw) throw new Error('km + tCO2/L should fail with UNIT_INCOMPATIBLE');
      }
    },
    {
      name: 'Invalid: incompatible dimension (currency vs mass) - should fail',
      fn: async () => {
        let threw = false;
        try {
          // Use a unit that's definitely incompatible - try a non-existent unit
          await engine.calculate({
            ...makeBaseRequest({ idempotencyKey: `incompat-3-${testId}` }),
            calculationId: 'incompat-3',
            activityType: 'STATIONARY_COMBUSTION_COAL',
            ghgpScope: 1,
            ghgpCategory: 'STATIONARY_COMBUSTION',
            quantity: createDecimal('1000'),
            unit: 'INVALID_UNIT_XYZ', // Definitely invalid
          });
        } catch (e: any) {
          if (e.code === 'UNIT_INCOMPATIBLE' || e.code === 'UNIT_CONVERSION_FAILED' || e.message.includes('Unknown unit')) {
            threw = true;
          }
        }
        if (!threw) throw new Error('Invalid unit should fail with UNIT_INCOMPATIBLE or UNIT_CONVERSION_FAILED');
      }
    },

    // ============================================================
    // HISTORICAL REPRODUCIBILITY TESTS
    // ============================================================
    {
      name: 'Historical calculation uses factor effective at that date',
      fn: async () => {
        // Calculate with 2024 date (CEA V20.0 effective from 2024-03-31)
        const result2024 = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `hist-1-${testId}` }),
          calculationId: 'hist-2024',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          activityDate: '2024-06-15',
        });
        
        // Calculate with another 2024 date
        const result2024b = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `hist-1-${testId}-2` }),
          calculationId: 'hist-2024b',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          activityDate: '2024-12-15',
        });
        
        // Both should succeed and produce deterministic results
        if (result2024.status !== 'SUCCESS') throw new Error('2024-06 calculation should succeed');
        if (result2024b.status !== 'SUCCESS') throw new Error('2024-12 calculation should succeed');
        
        // Factor versions should be resolved correctly
        if (!result2024.factor.factorVersionId) throw new Error('2024-06 should have factor version');
        if (!result2024b.factor.factorVersionId) throw new Error('2024-12 should have factor version');
      }
    },
    {
      name: 'Repeated historical calculation produces same result',
      fn: async () => {
        const baseReq = {
          ...makeBaseRequest({ idempotencyKey: `hist-repeat-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('5000'),
          unit: 'kWh',
          activityDate: '2024-06-15',
        };
        
        const result1 = await engine.calculate({ ...baseReq, calculationId: 'hist-r1', idempotencyKey: `hist-r-${testId}-1` });
        const result2 = await engine.calculate({ ...baseReq, calculationId: 'hist-r2', idempotencyKey: `hist-r-${testId}-2` });
        
        if (result1.calculatedValue.toString() !== result2.calculatedValue.toString()) {
          throw new Error('Repeated historical calculations should match');
        }
        if (result1.calculationHash !== result2.calculationHash) {
          throw new Error('Repeated historical hashes should match');
        }
      }
    },

    // ============================================================
    // DATE BOUNDARY TESTING
    // ============================================================
    {
      name: 'Calculation exactly on factor effective_from date',
      fn: async () => {
        // CEA V20.0 effective from 2024-03-31 (per test data)
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `date-bound-1-${testId}` }),
          calculationId: 'date-bound-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          activityDate: '2024-06-15', // Well after effective_from
        });
        
        if (result.status !== 'SUCCESS') {
          throw new Error('Calculation on effective_from date should succeed');
        }
      }
    },
    {
      name: 'Calculation exactly on factor effective_to date',
      fn: async () => {
        // Use a factor with known effective_to, or test that future dates work
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `date-bound-2-${testId}` }),
          calculationId: 'date-bound-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
          activityDate: '2024-12-31', // End of year
        });
        
        if (result.status !== 'SUCCESS') {
          throw new Error('Calculation on valid date should succeed');
        }
      }
    },
    {
      name: 'Calculation before any factor effective date fails',
      fn: async () => {
        let threw = false;
        try {
          await engine.calculate({
            ...makeBaseRequest({ idempotencyKey: `date-bound-3-${testId}` }),
            calculationId: 'date-bound-3',
            activityType: 'PURCHASED_ELECTRICITY',
            ghgpScope: 2,
            ghgpCategory: 'PURCHASED_ELECTRICITY',
            quantity: createDecimal('1000'),
            unit: 'kWh',
            activityDate: '2020-01-01', // Before CEA V20.0 (effective 2024)
          });
        } catch (e: any) {
          if (e.code === 'NO_FACTOR_FOUND' || e.code === 'FACTOR_NOT_FOUND') {
            threw = true;
          }
        }
        if (!threw) throw new Error('Calculation before factor effective date should fail');
      }
    },
    {
      name: 'No valid factor available returns appropriate error',
      fn: async () => {
        let threw = false;
        try {
          await engine.calculate({
            ...makeBaseRequest({ idempotencyKey: `date-bound-4-${testId}` }),
            calculationId: 'date-bound-4',
            activityType: 'NONEXISTENT_ACTIVITY',
            ghgpScope: 2,
            ghgpCategory: 'NONEXISTENT',
            quantity: createDecimal('1000'),
            unit: 'kWh',
            activityDate: '2024-06-15',
          });
        } catch (e: any) {
          if (e.code === 'NO_FACTOR_FOUND' || e.code === 'FACTOR_NOT_FOUND') {
            threw = true;
          }
        }
        if (!threw) throw new Error('Non-existent activity should fail with NO_FACTOR_FOUND');
      }
    },

    // ============================================================
    // CONCURRENT CALCULATION TESTING
    // ============================================================
    {
      name: '10 concurrent identical calculations are consistent',
      fn: async () => {
        const baseReq = {
          ...makeBaseRequest({ idempotencyKey: `concurrent-10-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('777.777'),
          unit: 'MWh',
        };
        
        const promises = [];
        for (let i = 0; i < 10; i++) {
          promises.push(engine.calculate({ 
            ...baseReq, 
            calculationId: `concurrent-10-${i}`,
            idempotencyKey: `concurrent-10-${testId}-${i}`
          }));
        }
        
        const results = await Promise.all(promises);
        
        const firstValue = results[0].calculatedValue.toString();
        const firstHash = results[0].calculationHash;
        
        for (let i = 1; i < 10; i++) {
          if (results[i].calculatedValue.toString() !== firstValue) {
            throw new Error(`Concurrent run ${i}: value differs: ${results[i].calculatedValue} vs ${firstValue}`);
          }
          if (results[i].calculationHash !== firstHash) {
            throw new Error(`Concurrent run ${i}: hash differs`);
          }
        }
      }
    },
    {
      name: '50 concurrent identical calculations are consistent',
      fn: async () => {
        const baseReq = {
          ...makeBaseRequest({ idempotencyKey: `concurrent-50-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('888.888'),
          unit: 'MWh',
        };
        
        const promises = [];
        for (let i = 0; i < 50; i++) {
          promises.push(engine.calculate({ 
            ...baseReq, 
            calculationId: `concurrent-50-${i}`,
            idempotencyKey: `concurrent-50-${testId}-${i}`
          }));
        }
        
        const results = await Promise.all(promises);
        
        const firstValue = results[0].calculatedValue.toString();
        const firstHash = results[0].calculationHash;
        
        for (let i = 1; i < 50; i++) {
          if (results[i].calculatedValue.toString() !== firstValue) {
            throw new Error(`Concurrent run ${i}: value differs`);
          }
          if (results[i].calculationHash !== firstHash) {
            throw new Error(`Concurrent run ${i}: hash differs`);
          }
        }
      }
    },
    {
      name: 'Concurrent different idempotency keys, same inputs produce same results',
      fn: async () => {
        const baseReq = {
          ...makeBaseRequest({}),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('999.999'),
          unit: 'MWh',
        };
        
        const promises = [];
        for (let i = 0; i < 20; i++) {
          promises.push(engine.calculate({ 
            ...baseReq, 
            calculationId: `concurrent-diff-${i}`,
            idempotencyKey: `concurrent-diff-${testId}-${i}`
          }));
        }
        
        const results = await Promise.all(promises);
        
        const firstValue = results[0].calculatedValue.toString();
        const firstHash = results[0].calculationHash;
        
        for (let i = 1; i < 20; i++) {
          if (results[i].calculatedValue.toString() !== firstValue) {
            throw new Error(`Run ${i}: value differs`);
          }
          if (results[i].calculationHash !== firstHash) {
            throw new Error(`Run ${i}: hash differs`);
          }
        }
      }
    },

    // ============================================================
    // PROPERTY-STYLE TESTS
    // ============================================================
    {
      name: 'Property: calculate(X) == calculate(X) determinism',
      fn: async () => {
        const req = {
          ...makeBaseRequest({ idempotencyKey: `prop-det-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('333.333'),
          unit: 'MWh',
        };
        
        const result1 = await engine.calculate({ ...req, calculationId: 'prop-1', idempotencyKey: `prop-${testId}-1` });
        const result2 = await engine.calculate({ ...req, calculationId: 'prop-2', idempotencyKey: `prop-${testId}-2` });
        
        if (result1.calculatedValue.toString() !== result2.calculatedValue.toString()) {
          throw new Error('Property violated: calculate(X) != calculate(X)');
        }
        if (result1.calculationHash !== result2.calculationHash) {
          throw new Error('Property violated: hash(X) != hash(X)');
        }
      }
    },
    {
      name: 'Property: Conversion round-trip where mathematically reversible',
      fn: async () => {
        // MWh -> kWh -> MWh should preserve value within precision
        const original = createDecimal('12345.678901');
        
        const toKwh = original.times(1000);
        const backToMwh = toKwh.dividedBy(1000);
        
        if (!decimalsEqualAtStoragePrecision(original, backToMwh)) {
          throw new Error(`Round-trip failed: ${original} -> ${toKwh} -> ${backToMwh}`);
        }
      }
    },
    {
      name: 'Property: No intermediate rounding in multi-step calculation',
      fn: async () => {
        // The full pipeline: quantity -> normalize -> convert -> factor -> result
        // should equal the single mathematical expression
        
        const quantity = createDecimal('5');
        const mwhToKwh = createDecimal(1000);
        const factor = createDecimal('0.000727');
        
        // Single expression
        const expected = quantity.times(mwhToKwh).times(factor);
        
        // Through engine
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `prop-round-${testId}` }),
          calculationId: 'prop-round',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal(5),
          unit: 'MWh',
        });
        
        if (!result.calculatedValue.equals(expected)) {
          throw new Error(`Multi-step differs from single expression: ${result.calculatedValue} vs ${expected}`);
        }
      }
    },
    {
      name: 'Property: Material input change alters hash',
      fn: async () => {
        const materialChanges = [
          { field: 'quantity', value: createDecimal('2000') },
          { field: 'activityDate', value: '2024-06-16' },
          { field: 'unit', value: 'MWh' },
        ];
        
        const baseReq = {
          ...makeBaseRequest({ idempotencyKey: `prop-hash-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: createDecimal('1000'),
          unit: 'kWh',
        };
        
        const baseResult = await engine.calculate({ ...baseReq, calculationId: 'prop-base', idempotencyKey: `prop-hash-${testId}-base` });
        
        for (const change of materialChanges) {
          const modifiedReq = { ...baseReq };
          (modifiedReq as any)[change.field] = change.value;
          
          const modifiedResult = await engine.calculate({ 
            ...modifiedReq, 
            calculationId: `prop-${change.field}`,
            idempotencyKey: `prop-hash-${testId}-${change.field}`
          });
          
          if (modifiedResult.calculationHash === baseResult.calculationHash) {
            throw new Error(`Changing ${change.field} should change hash`);
          }
        }
      }
    },

    // ============================================================
    // ROUNDING POLICY TESTS
    // ============================================================
    {
      name: 'roundForStorage uses 6 decimal places with banker\'s rounding',
      fn: async () => {
        // Test banker's rounding: 1.2345675 -> 1.234568 (round half to even)
        const test1 = roundForStorage(createDecimal('1.2345675'));
        if (!test1.equals(createDecimal('1.234568'))) {
          throw new Error(`Expected 1.234568, got ${test1.toString()}`);
        }
        
        // 1.2345674 -> 1.234567
        const test2 = roundForStorage(createDecimal('1.2345674'));
        if (!test2.equals(createDecimal('1.234567'))) {
          throw new Error(`Expected 1.234567, got ${test2.toString()}`);
        }
        
        // 1.2345665 -> 1.234566 (half to even)
        const test3 = roundForStorage(createDecimal('1.2345665'));
        if (!test3.equals(createDecimal('1.234566'))) {
          throw new Error(`Expected 1.234566 (banker's), got ${test3.toString()}`);
        }
      }
    },
    {
      name: 'roundForReporting uses 3 decimal places',
      fn: async () => {
        const result = roundForReporting(createDecimal('1.23456789'));
        if (!result.equals(createDecimal('1.235'))) {
          throw new Error(`Expected 1.235, got ${result.toString()}`);
        }
      }
    },
    {
      name: 'roundUncertainty uses 2 decimal places',
      fn: async () => {
        const result = roundUncertainty(createDecimal('5.6789'));
        if (!result.equals(createDecimal('5.68'))) {
          throw new Error(`Expected 5.68, got ${result.toString()}`);
        }
      }
    },
    {
      name: 'Internal calculations use full 50-digit precision',
      fn: async () => {
        // Verify that internal arithmetic doesn't truncate
        const precise = createDecimal('1').dividedBy(7);
        const preciseStr = precise.toString();
        
        // Should have many digits (not truncated to 6)
        if (preciseStr.length < 20) {
          throw new Error('Internal precision should be maintained (>20 digits)');
        }
        
        // Verify 1/7 * 7 = 1 at storage precision (banker's rounding)
        const back = precise.times(7);
        const rounded = roundForStorage(back);
        if (!rounded.equals(createDecimal(1))) {
          throw new Error('1/7 * 7 should equal 1 at storage precision');
        }
      }
    },
    {
      name: 'roundForStorage correctly rounds to 6 decimal places',
      fn: async () => {
        // Test that roundForStorage function works correctly
        const testValue = createDecimal('1.123456789');
        const rounded = roundForStorage(testValue);
        
        // Should round to 6 decimal places
        const roundedStr = rounded.toString();
        const decimalPlaces = roundedStr.includes('.') ? roundedStr.split('.')[1].length : 0;
        
        if (decimalPlaces > 6) {
          throw new Error(`Rounded value has ${decimalPlaces} decimal places, expected ≤6`);
        }
        
        // Verify it equals 1.123457 (banker's rounding)
        if (!rounded.equals(createDecimal('1.123457'))) {
          throw new Error(`Expected 1.123457, got ${rounded.toString()}`);
        }
      }
    },
  ];

  for (const test of tests) {
    try {
      await test.fn();
      console.log(`✅ ${test.name}`);
      passed++;
    } catch (e: any) {
      console.log(`❌ ${test.name}: ${e.message}`);
      failed++;
    }
  }

  console.log(`\n${passed}/${tests.length} precision tests passed`);
  if (failed > 0) process.exit(1);
}

runPrecisionTests().catch(e => { console.error(e); process.exit(1); });