const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

pool.query("SELECT enumlabel FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'credit_standard');")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());