const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

// Check price_per_credit_inr column
pool.query(`
  SELECT column_name, is_nullable, column_default 
  FROM information_schema.columns 
  WHERE table_name = 'carbon_batches' 
  AND column_name = 'price_per_credit_inr';
`)
  .then(r => console.log('Price column:', r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());