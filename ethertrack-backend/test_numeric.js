require('dotenv').config({ path: '.env' });
const { pool } = require('./db/pool');
pool.query("SELECT '1000'::numeric as val1, '300.00'::numeric as val2, '100.000000'::numeric as val3")
  .then(r => console.log(r.rows[0]))
  .catch(e => console.error(e))
  .finally(() => process.exit(0));