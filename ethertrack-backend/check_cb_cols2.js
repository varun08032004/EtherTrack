const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'carbon_batches' AND column_name LIKE '%user%';")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());