import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    const r = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_name LIKE '%facility%'");
    console.log('Facility tables:', r.rows);
    
    const r2 = await pool.query("SELECT * FROM facilities LIMIT 5");
    console.log('Facilities:', r2.rows);
  } catch(e) { console.error(e); }
  await pool.end();
}

check();