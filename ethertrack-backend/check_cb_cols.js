const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("SELECT id, user_id, admin_status, token_id, available_credits, project_name FROM carbon_batches LIMIT 1;")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());