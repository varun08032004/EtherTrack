const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
(async () => {
  const client = await pool.connect();
  try {
    const r = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'retirements'");
    console.log('retirements columns:', r.rows.map(r => r.column_name).join(', '));
    const c = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'credits'");
    console.log('credits columns:', c.rows.map(r => r.column_name).join(', '));
  } finally { client.release(); await pool.end(); }
})();