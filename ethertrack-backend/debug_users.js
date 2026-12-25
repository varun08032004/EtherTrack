const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("SELECT id, email, kyc_status, kyc_verified_at FROM users WHERE email LIKE 'e2e_test_%' LIMIT 5;")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());