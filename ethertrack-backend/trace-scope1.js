const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    
    // Check all emission activities for this user
    const acts = await client.query(`
      SELECT id, date, activity, quantity, unit, scope, category, factor, co2e, created_at
      FROM emission_activities 
      WHERE user_id = $1
      ORDER BY scope, date
    `, [userId]);
    
    console.log('=== ALL EMISSION ACTIVITIES ===\n');
    
    let scope1Total = 0;
    let scope2Total = 0;
    let scope3Total = 0;
    
    for (const act of acts.rows) {
      const calc = parseFloat(act.quantity) * parseFloat(act.factor);
      const stored = parseFloat(act.co2e);
      const diff = Math.abs(calc - stored);
      
      if (act.scope === 1) scope1Total += stored;
      else if (act.scope === 2) scope2Total += stored;
      else if (act.scope === 3) scope3Total += stored;
      
      console.log(`Scope ${act.scope} | ${act.date} | ${act.activity} | ${act.quantity} ${act.unit} × ${act.factor} = ${calc.toFixed(6)} (stored: ${stored.toFixed(6)}) ${diff < 0.001 ? '✓' : '✗ DIFF: ' + diff.toFixed(6)}`);
    }
    
    console.log('\n=== SCOPE TOTALS ===');
    console.log(`Scope 1: ${scope1Total.toFixed(6)} tCO₂e`);
    console.log(`Scope 2: ${scope2Total.toFixed(6)} tCO₂e`);
    console.log(`Scope 3: ${scope3Total.toFixed(6)} tCO₂e`);
    console.log(`Total:   ${(scope1Total + scope2Total + scope3Total).toFixed(6)} tCO₂e`);
    
    // Check factor registry for the Scope 1 activities
    console.log('\n=== FACTOR REGISTRY CHECK ===');
    const factors = await client.query(`
      SELECT factor_code, name, factor_value, unit_numerator, unit_denominator, ghg_scope, geography, source, source_version
      FROM emission_factors
      WHERE factor_code IN ('DIESEL_COMBUSTION', 'STATIONARY_COMBUSTION_DIESEL', 'NATURAL_GAS_COMBUSTION', 'STATIONARY_COMBUSTION_NATURAL_GAS', 'REFRIGERANT_R410A', 'MOBILE_COMBUSTION_DIESEL', 'AIR_TRAVEL_SHORT', 'UPSTREAM_TRANSPORT', 'AIR_TRAVEL_LONG')
      ORDER BY ghg_scope, factor_code
    `);
    
    console.log('Relevant factors:');
    for (const f of factors.rows) {
      console.log(`  ${f.factor_code}: ${f.factor_value} ${f.unit_numerator}/${f.unit_denominator} (scope ${f.ghg_scope}, ${f.geography}, ${f.source} ${f.source_version})`);
    }
    
  } finally { client.release(); await pool.end(); }
})();