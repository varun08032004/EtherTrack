import 'dotenv/config';
import { pool } from '../../db/pool.js';
import * as fs from 'fs';

async function main() {
  const sql = fs.readFileSync('./db/migrations/063_recreate_ghg_ledger_function.sql', 'utf8');
  await pool.query(sql);
  console.log('Migration 063 applied successfully');
  await pool.end();
}

main().catch(console.error);