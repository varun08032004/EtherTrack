import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`
    SELECT unit_code, base_unit_id, multiplier_to_base, dimension FROM units WHERE is_active = TRUE AND (unit_code LIKE '%pkm%' OR unit_code LIKE '%km%' OR unit_code LIKE '%m%')
    ORDER BY unit_code
  `);
  console.log('Units:');
  for (const row of result.rows) {
    console.log(`  ${row.unit_code} | base: ${row.base_unit_id} | mult: ${row.multiplier_to_base} | dim: ${row.dimension}`);
  }
  
  // Also check unit_aliases
  const aliases = await pool.query(`
    SELECT ua.alias, u.unit_code, u.base_unit_id, u.multiplier_to_base 
    FROM unit_aliases ua
    JOIN units u ON u.unit_id = ua.unit_id
    WHERE u.is_active = TRUE AND (ua.alias LIKE '%pkm%' OR ua.alias LIKE '%km%' OR u.unit_code LIKE '%m%')
    ORDER BY ua.alias
  `);
  console.log('\nAliases:');
  for (const row of aliases.rows) {
    console.log(`  ${row.alias} -> ${row.unit_code} | base: ${row.base_unit_id} | mult: ${row.multiplier_to_base}`);
  }
  
  await pool.end();
}

main().catch(console.error);