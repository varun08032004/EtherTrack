const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name LIKE '%kyc%';")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());