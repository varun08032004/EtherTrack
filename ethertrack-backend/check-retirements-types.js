const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    const r = await client.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'retirements' AND column_name IN ('token_id', 'amount', 'wallet_address', 'retired_by')");
    console.log('retirements columns:', JSON.stringify(r.rows, null, 2));
  } finally { client.release(); await pool.end(); }
})();