import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function test() {
  try {
    const r = await pool.query('SELECT facility_id, name, code, org_id FROM facilities');
    console.log('Facilities:', r.rows);
  } catch(e) { console.error(e); }
  await pool.end();
}

test();