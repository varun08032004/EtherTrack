const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  // Check activity_categories for refrigerants
  const cats = await pool.query("SELECT category_code, suggested_factor_id FROM activity_categories WHERE category_code LIKE '%REFRIGERANT%' OR category_code LIKE '%FUGITIVE%'");
  console.log('Activity categories for refrigerants:');
  cats.rows.forEach(c => console.log('  ', c));
  
  // Check emission_factors for refrigerants with their category
  const factors = await pool.query(`
    SELECT ef.factor_code, ef.category, ef.sub_category, ef.ghg_scope, ef.geography, ac.category_code
    FROM emission_factors ef
    LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
    WHERE ef.factor_code LIKE 'REFRIGERANT%'
  `);
  console.log('\nRefrigerant factors with category:');
  factors.rows.forEach(f => console.log('  ', f));
  
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });