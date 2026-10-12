const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  // Check factor_ids for refrigerants
  const factors = await pool.query(`
    SELECT factor_id, factor_code, category, sub_category, ghg_scope, geography
    FROM emission_factors
    WHERE factor_code LIKE 'REFRIGERANT%'
  `);
  console.log('Refrigerant factors:');
  factors.rows.forEach(f => console.log('  ', f));
  
  // Check activity_categories suggested_factor_ids
  const cats = await pool.query(`
    SELECT category_code, suggested_factor_id
    FROM activity_categories
    WHERE category_code LIKE 'REFRIGERANT%'
  `);
  console.log('\nActivity categories suggested_factor_ids:');
  cats.rows.forEach(c => console.log('  ', c));
  
  // Check if the join would work
  const joinTest = await pool.query(`
    SELECT ef.factor_code, ef.factor_id, ac.category_code, ac.suggested_factor_id
    FROM emission_factors ef
    LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
    WHERE ef.factor_code LIKE 'REFRIGERANT%'
  `);
  console.log('\nJoin test:');
  joinTest.rows.forEach(r => console.log('  ', r));
  
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });