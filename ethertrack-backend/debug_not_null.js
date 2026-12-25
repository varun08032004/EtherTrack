const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

pool.query(`
  SELECT column_name, is_nullable 
  FROM information_schema.columns 
  WHERE table_name = 'carbon_batches' 
  AND is_nullable = 'NO'
  ORDER BY ordinal_position;
`)
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => pool.end());