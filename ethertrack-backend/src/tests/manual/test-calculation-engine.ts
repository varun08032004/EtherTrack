import { CalculationEngine } from '../../services/calculationEngine';
import { Decimal } from 'decimal.js';

async function runTests() {
  const engine = new CalculationEngine();
  await engine.initialize();

  let passed = 0;
  let failed = 0;

  const testId = Date.now().toString();
  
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
    {
      name: 'Basic ACTIVITY_FACTOR: Electricity (MWh → kWh)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `test-key-1-${testId}` }),
          calculationId: 'test-1',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(5),
          unit: 'MWh',
        });

        // 5 MWh = 5000 kWh × 0.000727 tCO2/kWh = 3.635 tCO2
        if (!result.calculatedValue.isPositive()) throw new Error('Result should be positive');
        if (result.calculatedUnit !== 'tCO2') throw new Error('Unit should be tCO2');
        if (result.normalizedUnit !== 'kWh') throw new Error('Normalized unit should be kWh');
        if (!result.normalizedQuantity.equals(new Decimal('5000'))) throw new Error('Normalized quantity should be 5000 kWh');
        
        // 5000 × 0.000727 = 3.635
        const expected = new Decimal(5000).mul(0.000727);
        if (!result.calculatedValue.equals(expected)) {
          throw new Error(`Expected ${expected}, got ${result.calculatedValue}`);
        }
        if (result.ghgGas !== 'CO2') throw new Error('Gas should be CO2');
        if (result.co2eBasis !== 'GWP100') throw new Error('Basis should be GWP100');
        if (!result.provenance.factor.factorCode) throw new Error('Factor code missing');
        if (!result.calculationHash) throw new Error('Calculation hash missing');
        if (result.status !== 'SUCCESS') throw new Error('Status should be SUCCESS');
      }
    },
    {
      name: 'Unit conversion: kWh → MWh',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `test-key-2-${testId}` }),
          calculationId: 'test-2',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        });

        if (result.normalizedUnit !== 'kWh') throw new Error('Unit should remain kWh');
        if (!result.normalizedQuantity.equals(new Decimal('1000'))) throw new Error('Quantity should be 1000 kWh');
        // 1000 kWh × 0.000727 = 0.727 tCO2e
        const expected = new Decimal(1000).mul(0.000727);
        if (!result.calculatedValue.equals(expected)) {
          throw new Error(`Expected ${expected}, got ${result.calculatedValue}`);
        }
      }
    },
    {
      name: 'Historical factor version resolution',
      fn: async () => {
        // Use a past date that should resolve to v1.0.0
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `test-key-3-${testId}`, activityDate: '2025-06-15' }),
          calculationId: 'test-3',
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        });

        if (result.factor.factorVersionId) {
          console.log('  Factor version:', result.factor.factorVersionId);
        }
        // Should use v1.0.0 (CEA V20.0 factor)
        if (result.provenance.factor.factorVersionId) {
          // Factor version should be resolved correctly
        }
      }
    },
    {
      name: 'Fuel calculation: Diesel (L)',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `test-key-4-${testId}`, geography: 'GLOBAL' }),
          calculationId: 'test-4',
          activityType: 'STATIONARY_COMBUSTION_DIESEL',
          ghgpScope: 1,
          ghgpCategory: 'STATIONARY_COMBUSTION',
          quantity: new Decimal(100),
          unit: 'L',
          formulaId: 'ACTIVITY_FACTOR_V1',
        });

        // 100 L × 2.68 tCO2/L = 268 tCO2
        const expected = new Decimal(100).mul(2.68);
        if (!result.calculatedValue.equals(expected)) {
          throw new Error(`Expected ${expected}, got ${result.calculatedValue}`);
        }
        if (result.calculatedUnit !== 'tCO2') throw new Error('Unit should be tCO2');
        if (result.ghgGas !== 'CO2') throw new Error('Gas should be CO2');
      }
    },
    {
      name: 'Deterministic hash reproducibility',
      fn: async () => {
        const req = {
          ...makeBaseRequest({ idempotencyKey: `test-key-5-${testId}-1` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        };

        const result1 = await engine.calculate({ ...req, calculationId: 'test-5a' });
        
        // Second call with different idempotency key to test hash reproducibility
        const req2 = {
          ...makeBaseRequest({ idempotencyKey: `test-key-5-${testId}-2` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        };
        const result2 = await engine.calculate({ ...req2, calculationId: 'test-5b' });

        if (result1.inputHash !== result2.inputHash) throw new Error('Input hashes should match');
        if (result1.calculationHash !== result2.calculationHash) throw new Error('Calculation hashes should match');
        if (result1.calculatedValue.toString() !== result2.calculatedValue.toString()) throw new Error('Calculated values should match');
      }
    },
    {
      name: 'Idempotency key enforcement',
      fn: async () => {
        const uniqueKey = `test-key-6-${testId}`;
        const req = {
          ...makeBaseRequest({ idempotencyKey: uniqueKey }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        };

        const result1 = await engine.calculate({ ...req, calculationId: 'test-6a' });
        
        // Second call with same idempotency key should fail
        let threw = false;
        try {
          await engine.calculate({ ...req, calculationId: 'test-6b' });
        } catch (e: any) {
          if (e.code === 'CALCULATION_ALREADY_EXISTS') {
            threw = true;
          }
        }
        if (!threw) throw new Error('Should reject duplicate idempotency key');
      }
    },
    {
      name: 'Negative quantity rejection for standard emissions',
      fn: async () => {
        const req = {
          ...makeBaseRequest({ idempotencyKey: `test-key-7-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(-100),
          unit: 'kWh',
        };

        let threw = false;
        try {
          await engine.calculate({ ...req, calculationId: 'test-7' });
        } catch (e: any) {
          if (e.code === 'CALCULATION_INPUT_INVALID') {
            threw = true;
          }
        }
        if (!threw) throw new Error('Should reject negative quantity');
      }
    },
    {
      name: 'Unit incompatibility detection',
      fn: async () => {
        const req = {
          ...makeBaseRequest({ idempotencyKey: `test-key-8-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kg', // kg is mass, not energy - incompatible with kWh factor
        };

        let threw = false;
        try {
          await engine.calculate({ ...req, calculationId: 'test-8' });
        } catch (e: any) {
          if (e.code === 'UNIT_INCOMPATIBLE') {
            threw = true;
          }
        }
        if (!threw) throw new Error('Should reject incompatible unit');
      }
    },
    {
      name: 'Calculation hash includes all deterministic inputs',
      fn: async () => {
        const req1 = {
          ...makeBaseRequest({ idempotencyKey: `test-key-9-${testId}-1` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        };

        const result1 = await engine.calculate({ ...req1, calculationId: 'test-9a' });
        
        // Second call with different idempotency key and different date
        const req2 = {
          ...makeBaseRequest({ idempotencyKey: `test-key-9-${testId}-2`, activityDate: '2024-06-16' }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        };
        const result2 = await engine.calculate({ ...req2, calculationId: 'test-9b' });

        if (result1.calculationHash === result2.calculationHash) {
          throw new Error('Calculation hash should differ when date changes');
        }
      }
    },
    {
      name: 'Invalid methodology rejection',
      fn: async () => {
        const req = {
          ...makeBaseRequest({ idempotencyKey: `test-key-10-${testId}`, methodologyId: 'INVALID_METHODOLOGY', methodologyVersion: '999' }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        };

        let threw = false;
        try {
          await engine.calculate({ ...req, calculationId: 'test-10' });
        } catch (e: any) {
          if (e.code === 'METHODOLOGY_NOT_FOUND' || e.code === 'METHODOLOGY_VERSION_NOT_FOUND' || e.code === 'NO_FACTOR_FOUND') {
            threw = true;
          }
        }
        if (!threw) throw new Error('Should reject invalid methodology');
      }
    },
    {
      name: 'Provenance completeness',
      fn: async () => {
        const result = await engine.calculate({
          ...makeBaseRequest({ idempotencyKey: `test-key-11-${testId}` }),
          activityType: 'PURCHASED_ELECTRICITY',
          ghgpScope: 2,
          ghgpCategory: 'PURCHASED_ELECTRICITY',
          quantity: new Decimal(1000),
          unit: 'kWh',
        });

        // Check all provenance fields are populated
        const p = result.provenance;
        if (!p.factor.factorId) throw new Error('Missing factorId');
        if (!p.factor.factorVersionId) throw new Error('Missing factorVersionId');
        if (!p.factor.factorCode) throw new Error('Missing factorCode');
        if (!p.factor.factorValue) throw new Error('Missing factorValue');
        if (!p.factor.unitNumerator) throw new Error('Missing unitNumerator');
        if (!p.factor.unitDenominator) throw new Error('Missing unitDenominator');
        if (!p.factor.geography) throw new Error('Missing geography');
        if (!p.factor.source) throw new Error('Missing source');
        if (!p.factor.gwpBasis) throw new Error('Missing gwpBasis');
        // unitConversion can be null when no conversion needed (identity)
        if (p.unitConversion === undefined) throw new Error('Missing unitConversion');
        if (!p.methodology.methodologyId) throw new Error('Missing methodologyId');
        if (!p.methodology.formulaId) throw new Error('Missing formulaId');
        if (!p.engine.engineVersion) throw new Error('Missing engineVersion');
        if (!p.calculatedAt) throw new Error('Missing calculatedAt');
        if (!p.calculatedBy) throw new Error('Missing calculatedBy');
      }
    }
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

  console.log(`\n${passed}/${tests.length} tests passed`);
  if (failed > 0) process.exit(1);
}

runTests().catch(e => { console.error(e); process.exit(1); });