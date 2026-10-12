const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT ef.factor_code, ef.category, ef.ghg_scope, ef.geography, ef.unit_numerator, ef.unit_denominator FROM emission_factors ef WHERE ef.is_active = true AND ef.factor_code LIKE 'PURCHASED%'");
  console.log('PURCHASED factors:');
  result.rows.forEach(c => console.log('  ', c));
  
  const result2 = await pool.query("SELECT ef.factor_code, ef.category, ef.ghg_scope, ef.geography, ef.unit_numerator, ef.unit_denominator FROM emission_factors ef WHERE ef.is_active = true AND ef.factor_code LIKE 'UPSTREAM%'");
  console.log('\nUPSTREAM factors:');
  result2.rows.forEach(c => console.log('  ', c));
  
  const result3 = await pool.query("SELECT ef.factor_code, ef.category, ef.ghg_scope, ef.geography, ef.unit_numerator, ef.unit_denominator FROM emission_factors ef WHERE ef.is_active = true AND ef.factor_code LIKE 'BUSINESS%'");
  console.log('\nBUSINESS factors:');
  result3.rows.forEach(c => console.log('  ', c));
  
  const result4 = await pool.query("SELECT ef.factor_code, ef.category, ef.ghg_scope, ef.geography, ef.unit_numerator, ef.unit_denominator FROM emission_factors ef WHERE ef.is_active = true AND ef.factor_code LIKE 'WASTE%'");
  console.log('\nWASTE factors:');
  result4.rows.forEach(c => console.log('  ', c));
  
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });