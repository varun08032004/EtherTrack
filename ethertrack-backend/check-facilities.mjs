import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    const r = await pool.query("SELECT facility_id, name, code, country, city, state, org_id FROM facilities WHERE is_active = true");
    console.log('All facilities:', r.rows);
  } catch(e) { console.error(e); }
  await pool.end();
}

check();