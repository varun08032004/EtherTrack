require('dotenv').config({ path: '.env' });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'carbon_batches' ORDER BY ordinal_position")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => process.exit(0));