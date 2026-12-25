const { Pool } = require('pg');
const crypto = require('crypto');
const fs = require('fs');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

const sql = fs.readFileSync('db/migrations/088_add_case_variant_units.sql', 'utf8');
const hash = crypto.createHash('sha256').update(sql).digest('hex').substring(0, 16);
console.log('New hash:', hash);

pool.query("UPDATE schema_migrations SET checksum = $1 WHERE version = '088'", [hash])
  .then(() => console.log('Checksum updated'))
  .catch(e => console.error(e))
  .finally(() => pool.end());