const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

// Check what columns exist in carbon_batches
pool.query(`
  SELECT column_name, is_nullable, column_default 
  FROM information_schema.columns 
  WHERE table_name = 'carbon_batches' 
  AND column_name IN ('id', 'developer_id', 'admin_status', 'token_id', 'available_credits', 'project_name', 'listing_id_onchain', 'price_per_credit_inr', 'listed_quantity', 'updated_at')
  ORDER BY ordinal_position;
`)
  .then(r => console.log('Columns:', r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());