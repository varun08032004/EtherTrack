require('dotenv').config();
const {pool} = require('../../../db/pool.js');
const fs = require('fs');

async function main() {
  const sql = fs.readFileSync('./db/migrations/066_authoritative_ledger_contract.sql', 'utf8');
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Migration 066 applied successfully');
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