import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    const r = await pool.query("SELECT id FROM users LIMIT 5");
    console.log('Users:', r.rows);
  } catch(e) { console.error(e); }
  await pool.end();
}

check();