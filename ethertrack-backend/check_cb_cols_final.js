const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'carbon_batches' ORDER BY ordinal_position;")
  .then(r => console.log('Columns:', r.rows.length, r.rows.map(c => c.column_name)))
  .catch(e => console.error(e))
  .finally(() => pool.end());