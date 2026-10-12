const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT indexname FROM pg_indexes WHERE tablename = 'emission_calculations'");
  console.log('emission_calculations indexes:');
  result.rows.forEach(c => console.log('  ', c.indexname));
  
  const result2 = await pool.query("SELECT indexname FROM pg_indexes WHERE tablename = 'ghg_ledger'");
  console.log('\nghg_ledger indexes:');
  result2.rows.forEach(c => console.log('  ', c.indexname));
  
  const result3 = await pool.query("SELECT indexname FROM pg_indexes WHERE tablename = 'emission_factors'");
  console.log('\nemission_factors indexes:');
  result3.rows.forEach(c => console.log('  ', c.indexname));
  
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });