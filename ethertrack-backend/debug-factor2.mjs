import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    // Check what factors are suggested by activity categories
    const r1 = await pool.query(`
      SELECT ac.category_code, ac.name, ac.suggested_factor_id, ef.factor_code, ef.category
      FROM activity_categories ac
      LEFT JOIN emission_factors ef ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.is_active = true
      ORDER BY ac.ghg_scope, ac.category_code
    `);
    console.log('Activity categories with suggested factors:');
    r1.rows.forEach(r => console.log(r.category_code, r.name, r.suggested_factor_id, r.factor_code, r.category));
    
    // Check emission factors
    const r2 = await pool.query(`
      SELECT factor_id, factor_code, category, geography, ghg_scope, source, is_active
      FROM emission_factors
      WHERE is_active = true
      ORDER BY ghg_scope, factor_code
    `);
    console.log('\nActive emission factors:');
    r2.rows.forEach(r => console.log(r.factor_code, r.category, r.geography, r.ghg_scope, r.source, r.is_active));
  } catch(e) { console.error(e); }
  await pool.end();
}

check();