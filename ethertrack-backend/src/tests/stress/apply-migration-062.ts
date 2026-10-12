import 'dotenv/config';
import { pool } from '../../db/pool.js';
import * as fs from 'fs';

async function main() {
  const sql = fs.readFileSync('./db/migrations/062_drop_ghg_ledger_function.sql', 'utf8');
  await pool.query(sql);
  console.log('Migration 062 applied successfully');
  await pool.end();
}

main().catch(console.error);