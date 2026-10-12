import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function verify() {
  try {
    // Check key tables
    const tables = [
      'emission_factors',
      'activity_categories', 
      'facilities',
      'facility_types',
      'ai_model_invocations',
      'ml_model_registry',
      'ml_model_versions',
      'emission_calculations',
      'calculation_runs'
    ];
    
    for (const table of tables) {
      const r = await pool.query(`SELECT COUNT(*) FROM ${table}`);
      console.log(`${table}: ${r.rows[0].count} rows`);
    }
    
    // Check specific data
    const factors = await pool.query("SELECT factor_code, category FROM emission_factors WHERE factor_code LIKE 'TRANSPORT%' OR factor_code LIKE 'TRAVEL%'");
    console.log('\nTransport/Travel factors:');
    console.table(factors.rows);
    
    const facilities = await pool.query("SELECT facility_id, name, code FROM facilities WHERE facility_id IN ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000005')");
    console.log('\nTest facilities:');
    console.table(facilities.rows);
    
    const categories = await pool.query("SELECT category_code, name FROM activity_categories WHERE category_code IN ('TRANSPORT', 'BUSINESS_TRAVEL')");
    console.log('\nCategories:');
    console.table(categories.rows);
    
  } catch(e) { console.error(e); }
  await pool.end();
}

verify();