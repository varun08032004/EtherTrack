require('dotenv').config({ path: '.env' });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  try {
    const r = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='trades' ORDER BY ordinal_position");
    console.log('trades columns:', r.rows.map(x => x.column_name).join(', '));
    console.log('Count:', r.rows.length);
  } finally { await pool.end(); }
})();