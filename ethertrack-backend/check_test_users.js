const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 1 });
pool.query("SELECT id, email, wallet_address FROM users WHERE email LIKE 'e2e_test_%'").then(r => {
  console.log('Test users:', r.rows.length);
  r.rows.forEach(row => console.log(' -', row.email, 'wallet:', row.wallet_address));
  pool.end();
}).catch(e => console.error('Error:', e.message));