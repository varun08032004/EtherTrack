const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("ALTER TABLE users ALTER COLUMN email_otp TYPE character varying(255);")
  .then(() => console.log('Column altered'))
  .catch(e => console.error(e))
  .finally(() => pool.end());