const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    const r = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'retirements' AND is_nullable = 'NO' AND column_default IS NULL");
    console.log('retirements required columns:', r.rows.map(r => r.column_name).join(', '));
  } finally { client.release(); await pool.end(); }
})();