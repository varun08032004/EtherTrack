process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
pool.query("SELECT COUNT(*) FROM users WHERE email LIKE '%e2e_%'").then(r => {
  console.log('Test users remaining:', r.rows[0].count);
  pool.end();
}).catch(e => console.error('Error:', e.message));