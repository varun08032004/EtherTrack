require('dotenv').config();
const {pool} = require('../../../db/pool.js');
const fs = require('fs');

async function main() {
  const sql = fs.readFileSync('./db/migrations/077_add_factor_resolution_index.sql', 'utf8');
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Migration 077 applied successfully');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', e.message);
    throw e;
  } finally {
    client.release();
  }
  
  await pool.end();
}

main().catch(console.error);