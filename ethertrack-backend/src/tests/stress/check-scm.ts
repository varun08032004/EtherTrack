import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT unit_code FROM units WHERE unit_code ILIKE 'scm%' OR unit_code ILIKE 'nm3%' OR unit_code ILIKE 'scf%'");
  console.log(r.rows);
  await pool.end();
}

main().catch(console.error);