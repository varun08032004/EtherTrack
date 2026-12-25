const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

// Add price_per_credit_inr column
pool.query(`
  ALTER TABLE carbon_batches 
  ADD COLUMN IF NOT EXISTS price_per_credit_inr NUMERIC(20, 2);
`)
  .then(() => console.log('Column added'))
  .catch(e => console.error(e))
  .finally(() => pool.end());