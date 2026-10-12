import 'dotenv/config';
import { pool } from '../../db/pool.js';
import * as fs from 'fs';

async function main() {
  const sql = fs.readFileSync('./db/migrations/065_recreate_ghg_ledger_function_v2.sql', 'utf8');
  await pool.query(sql);
  console.log('Migration 065 applied successfully');
  await pool.end();
}

main().catch(console.error);