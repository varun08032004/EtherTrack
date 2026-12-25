const { pool } = require('./db/pool');

async function fix() {
  await pool.query("UPDATE schema_migrations SET checksum = '485dca1f2cfa64b5' WHERE version = '002'");
  console.log('Fixed checksum for 002');
  await pool.end();
}

fix().catch(console.error);