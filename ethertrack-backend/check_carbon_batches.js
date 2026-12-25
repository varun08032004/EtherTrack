const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });
pool.query("SELECT column_name, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'carbon_batches' AND column_name IN ('batch_number', 'serial_number_from', 'serial_number_to');")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());