const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  try {
    const r = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='wallet_transactions' ORDER BY ordinal_position");
    console.log('wallet_transactions columns:', r.rows.map(x => x.column_name).join(', '));
  } finally { await pool.end(); }
})();