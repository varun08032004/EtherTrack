import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Testing Reporting Source of Truth ===\n');
  
  // Compare totals from emission_calculations vs ghg_ledger
  const calc = await safeQuery(`
    SELECT 
      SUM(CASE WHEN ghg_scope = 1 THEN co2e ELSE 0 END) as scope1,
      SUM(CASE WHEN ghg_scope = 2 THEN co2e ELSE 0 END) as scope2,
      SUM(CASE WHEN ghg_scope = 3 THEN co2e ELSE 0 END) as scope3,
      SUM(co2e) as total
    FROM emission_calculations
    WHERE status = 'SUCCESS'
    AND org_id = '00000000-0000-0000-0000-000000000001'
  `);
  console.log('emission_calculations totals:', JSON.stringify(calc.rows[0], null, 2));
  
  const ledger = await safeQuery(`
    SELECT 
      SUM(CASE WHEN ghg_scope = 1 THEN co2e ELSE 0 END) as scope1,
      SUM(CASE WHEN ghg_scope = 2 THEN co2e ELSE 0 END) as scope2,
      SUM(CASE WHEN ghg_scope = 3 THEN co2e ELSE 0 END) as scope3,
      SUM(co2e) as total
    FROM ghg_ledger
    WHERE state = 'POSTED'
    AND classification = 'AUTHORITATIVE'
    AND organization_id = '00000000-0000-0000-0000-000000000001'
  `);
  console.log('ghg_ledger (authoritative) totals:', JSON.stringify(ledger.rows[0], null, 2));
  
  // Compare
  const c1 = parseFloat(calc.rows[0].scope1 || 0);
  const c2 = parseFloat(calc.rows[0].scope2 || 0);
  const c3 = parseFloat(calc.rows[0].scope3 || 0);
  const ct = parseFloat(calc.rows[0].total || 0);
  
  const l1 = parseFloat(ledger.rows[0].scope1 || 0);
  const l2 = parseFloat(ledger.rows[0].scope2 || 0);
  const l3 = parseFloat(ledger.rows[0].scope3 || 0);
  const lt = parseFloat(ledger.rows[0].total || 0);
  
  console.log('\nComparison:');
  console.log(`Scope 1: Calc=${c1}, Ledger=${l1}, Match=${Math.abs(c1-l1) < 0.001 ? 'YES' : 'NO'}`);
  console.log(`Scope 2: Calc=${c2}, Ledger=${l2}, Match=${Math.abs(c2-l2) < 0.001 ? 'YES' : 'NO'}`);
  console.log(`Scope 3: Calc=${c3}, Ledger=${l3}, Match=${Math.abs(c3-l3) < 0.001 ? 'YES' : 'NO'}`);
  console.log(`Total:   Calc=${ct}, Ledger=${lt}, Match=${Math.abs(ct-lt) < 0.001 ? 'YES' : 'NO'}`);
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);