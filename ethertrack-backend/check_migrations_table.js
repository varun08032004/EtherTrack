const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%migration%';")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());