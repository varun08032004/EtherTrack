import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    const r = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'facility_types'");
    console.log('facility_types columns:', r.rows);
    
    const r2 = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'facilities'");
    console.log('facilities columns:', r2.rows);
  } catch(e) { console.error(e); }
  await pool.end();
}

check();