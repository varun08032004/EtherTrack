require('dotenv').config({ path: '.env' });
const { pool } = require('./db/pool');
pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'retirements'")
  .then(r => console.log(r.rows))
  .catch(e => console.error(e))
  .finally(() => process.exit(0));