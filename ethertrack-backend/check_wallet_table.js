process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

pool.query("SELECT table_name FROM information_schema.tables WHERE table_name = 'wallet_transactions'").then(r => {
  console.log('wallet_transactions exists:', r.rows.length > 0);
  pool.end();
}).catch(e => console.error('Error:', e.message));