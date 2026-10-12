import 'dotenv/config';
import { pool } from '../../db/pool.js';
import * as fs from 'fs';

async function main() {
  const sql = fs.readFileSync('./db/migrations/061_fix_ghg_ledger_posting_function.sql', 'utf8');
  await pool.query(sql);
  console.log('Migration 061 applied successfully');
  await pool.end();
}

main().catch(console.error);