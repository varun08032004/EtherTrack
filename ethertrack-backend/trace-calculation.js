const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    
    // 1. Check emission_activities for this user
    console.log('=== EMISSION ACTIVITIES ===');
    const acts = await client.query(`
      SELECT id, user_id, org_id, activity, quantity, unit, scope, category,
             factor, co2e, ef_version_id, factor_version_id, calculation_engine_version,
             normalized_quantity, normalized_unit, unit_conversion_applied,
             co2_tonnes, ch4_tonnes, n2o_tonnes, calculation_id, created_at
      FROM emission_activities 
      WHERE user_id = $1
      ORDER BY created_at DESC
    `, [userId]);
    console.log(JSON.stringify(acts.rows, null, 2));
    
    // 2. Check ghg_ledger entries for this user
    console.log('\n=== GHG LEDGER ===');
    const ledger = await client.query(`
      SELECT ledger_id, organization_id, facility_id, source_type, source_job_id,
             activity_date, ghg_scope, scope_3_category, canonical_activity_type,
             emission_category, geography, original_quantity, original_unit,
             normalized_quantity, normalized_unit, unit_conversion,
             factor_id, factor_version_id, factor_code, factor_value,
             factor_unit_numerator, factor_unit_denominator, factor_geography,
             factor_methodology, factor_effective_from, factor_source,
             factor_gwp_basis, factor_uncertainty_pct, calculation_method,
             engine_version, formula_id, formula_version, co2e, ghg_gas,
             co2e_basis, uncertainty_pct, gas_breakdown, allocation_method,
             allocation_factor, allocation_basis, calculation_hash, input_hash,
             provenance_hash, calculation_details, state, posted_at, posted_by,
             classification
      FROM ghg_ledger 
      WHERE posted_by = $1
      ORDER BY activity_date DESC
      LIMIT 5
    `, [userId]);
    console.log(JSON.stringify(ledger.rows, null, 2));
    
    // 3. Check emission_factors table for the CEA factor
    console.log('\n=== EMISSION FACTORS (CEA) ===');
    const factors = await client.query(`
      SELECT factor_id, factor_code, factor_value, factor_unit_numerator, 
             factor_unit_denominator, factor_geography, factor_methodology,
             factor_effective_from, factor_source, factor_gwp_basis, version
      FROM emission_factors
      WHERE factor_code LIKE '%CEA%' OR factor_code LIKE '%GRID%' OR factor_source LIKE '%CEA%'
      ORDER BY factor_effective_from DESC
      LIMIT 10
    `);
    console.log(JSON.stringify(factors.rows, null, 2));
    
    // 4. Check calculation runs if any
    console.log('\n=== CALCULATION RUNS ===');
    const calcs = await client.query(`
      SELECT id, organization_id, user_id, status, total_rows, successful_rows,
             failed_rows, created_at, completed_at, engine_version
      FROM calculation_runs
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 5
    `, [userId]);
    console.log(JSON.stringify(calcs.rows, null, 2));
    
  } finally { client.release(); await pool.end(); }
})();