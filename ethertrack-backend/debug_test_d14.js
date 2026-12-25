const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

// Check constraints on carbon_batches
pool.query(`
  SELECT conname, contype, pg_get_constraintdef(oid) 
  FROM pg_constraint 
  WHERE conrelid = 'carbon_batches'::regclass;
`)
  .then(r => console.log('Constraints:', r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());