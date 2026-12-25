const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("SELECT org_id, name FROM organizations;")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());