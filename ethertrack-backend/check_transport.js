const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT ef.factor_code, ef.category, ef.sub_category, ef.ghg_scope, ac.category_code FROM emission_factors ef JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id WHERE ef.factor_code = 'TRANSPORT_ROAD_FREIGHT_IPCC_2006'");
  console.log('TRANSPORT_ROAD_FREIGHT_IPCC_2006:');
  result.rows.forEach(c => console.log('  ', c.factor_code, '|', c.category, '|', c.sub_category, '|', c.ghg_scope, '|', c.category_code));
  
  const result2 = await pool.query("SELECT ef.factor_code, ef.category, ef.sub_category, ef.ghg_scope, ac.category_code FROM emission_factors ef JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id WHERE ef.factor_code = 'IN-ROAD-FREIGHT-HGV-2024'");
  console.log('\nIN-ROAD-FREIGHT-HGV-2024:');
  result2.rows.forEach(c => console.log('  ', c.factor_code, '|', c.category, '|', c.sub_category, '|', c.ghg_scope, '|', c.category_code));
  
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });