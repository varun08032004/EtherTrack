import 'dotenv/config';
import { pool } from '../../../db/pool.js';
import { CalculationEngine } from '../../../src/services/calculationEngine/CalculationEngine.js';

async function main() {
  const before = await pool.query("SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED'");
  console.log('Before test - POSTED ledger entries:', before.rows[0].count);
  
  // Run a simple calculation
  const engine = new CalculationEngine();
  await engine.initialize();
  
  const result = await engine.calculate({
    idempotencyKey: 'test-ledger-' + Date.now(),
    organizationId: '00000000-0000-0000-0000-000000000001',
    activityType: 'DIESEL_COMBUSTION',
    quantity: 1000,
    unit: 'L',
    activityDate: '2024-01-15',
    ghgpScope: 1,
    ghgpCategory: 'Stationary Combustion',
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    factorCode: 'IN-DIESEL-HSD-STATIONARY-2024',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    qualityTier: 'MEASURED',
    calculationMethod: 'ACTIVITY_FACTOR',
    geography: 'INDIA',
    metadata: { test: true }
  });
  
  console.log('Calculation result:', result);
  
  const after = await pool.query("SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED'");
  console.log('After test - POSTED ledger entries:', after.rows[0].count);
  
  await pool.end();
}

main().catch(console.error);