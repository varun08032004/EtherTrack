import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`
    SELECT factor_code, name, factor_value, unit_numerator, unit_denominator, category, geography, source
    FROM emission_factors
    WHERE is_active = true
    ORDER BY category, factor_code
  `);
  console.log('Active emission factors:');
  for (const row of result.rows) {
    console.log(`  ${row.factor_code} | ${row.category} | ${row.geography} | ${row.unit_numerator}/${row.unit_denominator} | ${row.factor_value} | ${row.source}`);
  }
  
  const cats = await pool.query(`
    SELECT category_code, name, suggested_factor_id, template_id, ghg_scope
    FROM activity_categories
    ORDER BY category_code
  `);
  console.log('\nActivity categories:');
  for (const row of cats.rows) {
    console.log(`  ${row.category_code} | ${row.name} | scope: ${row.ghg_scope} | factor: ${row.suggested_factor_id} | template: ${row.template_id}`);
  }
  
  await pool.end();
}

main().catch(console.error);