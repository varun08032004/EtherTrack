import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    const r = await pool.query("SELECT factor_code, category, geography, source FROM emission_factors WHERE factor_code LIKE 'IN-%' ORDER BY factor_code");
    console.table(r.rows);
    const r2 = await pool.query("SELECT count(*) FROM emission_factors WHERE factor_code LIKE 'IN-%'");
    console.log('Total IN factors:', r2.rows[0].count);
  } catch(e) { console.error(e); }
  await pool.end();
}

check();