import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    // Check the exact IDs
    const r = await pool.query(`
      SELECT ac.category_code, ac.suggested_factor_id, ef.factor_id, ef.factor_code
      FROM activity_categories ac
      JOIN emission_factors ef ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = 'STATIONARY_COMBUSTION_DIESEL'
    `);
    console.log('Join result:', r.rows);
    
    // Check the exact IDs
    const r2 = await pool.query(`
      SELECT factor_id, factor_code FROM emission_factors WHERE factor_code = 'FUEL_DIESEL_IPCC_2006'
    `);
    console.log('Emission factor ID:', r2.rows);
    
    const r3 = await pool.query(`
      SELECT suggested_factor_id FROM activity_categories WHERE category_code = 'STATIONARY_COMBUSTION_DIESEL'
    `);
    console.log('Suggested factor ID:', r3.rows);
  } catch(e) { console.error(e); }
  await pool.end();
}

check();