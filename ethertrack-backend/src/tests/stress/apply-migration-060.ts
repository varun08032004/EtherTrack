import 'dotenv/config';
import { pool } from '../../db/pool.js';
import * as fs from 'fs';

async function main() {
  const sql = fs.readFileSync('./db/migrations/060_ghg_ledger.sql', 'utf8');
  await pool.query(sql);
  console.log('Migration applied successfully');
  await pool.end();
}

main().catch(console.error);