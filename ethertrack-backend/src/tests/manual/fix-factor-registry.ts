import 'dotenv/config';
import { pool } from '../../db/pool.js';
import { v4 as uuidv4 } from 'uuid';

async function main() {
  console.log('=== FIXING FACTOR REGISTRY FOR BENCHMARK ACTIVITIES ===\n');
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // 1. Add missing WASTE_DISPOSAL activity category
    console.log('1. Adding WASTE_DISPOSAL activity category...');
    const wasteCategoryId = uuidv4();
    await client.query(`
      INSERT INTO activity_categories (category_id, template_id, category_code, name, description, ghg_scope, suggested_factor_id)
      SELECT $1, mt.template_id, 'WASTE_DISPOSAL', 'Waste Disposal', 'Waste disposal and treatment activities', 3, ef.factor_id
      FROM emission_factors ef
      CROSS JOIN methodology_templates mt
      WHERE ef.factor_code = 'IN-HAZ-WASTE-LANDFILL-2024'
        AND mt.template_code = 'GHG_PROTOCOL_CORPORATE'
      ON CONFLICT (category_code) DO UPDATE SET
        suggested_factor_id = EXCLUDED.suggested_factor_id,
        template_id = EXCLUDED.template_id,
        ghg_scope = EXCLUDED.ghg_scope
    `, [wasteCategoryId]);
    console.log('  ✓ WASTE_DISPOSAL category added/updated');
    
    // 2. Fix UPSTREAM_TRANSPORT - currently points to courier, should point to road freight HGV
    console.log('\n2. Fixing UPSTREAM_TRANSPORT to point to IN-ROAD-FREIGHT-HGV-2024...');
    await client.query(`
      UPDATE activity_categories 
      SET suggested_factor_id = (
        SELECT factor_id FROM emission_factors WHERE factor_code = 'IN-ROAD-FREIGHT-HGV-2024'
      )
      WHERE category_code = 'UPSTREAM_TRANSPORT'
    `);
    console.log('  ✓ UPSTREAM_TRANSPORT now points to IN-ROAD-FREIGHT-HGV-2024');
    
    await client.query('COMMIT');
    console.log('\n✓ All fixes committed!');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error:', error);
    throw error;
  } finally {
    client.release();
  }
  
  // Verify the fixes
  console.log('\n=== VERIFICATION ===\n');
  
  const benchmarkActivities = [
    { canonical: 'GRID_ELECTRICITY', category: 'PURCHASED_ELECTRICITY', factorCode: 'IN-GRID-AVG-2024' },
    { canonical: 'DIESEL_COMBUSTION', category: 'STATIONARY_COMBUSTION_DIESEL', factorCode: 'IN-DIESEL-HSD-STATIONARY-2024' },
    { canonical: 'LPG_COMBUSTION', category: 'STATIONARY_COMBUSTION_LPG', factorCode: 'IN-LPG-COMMERCIAL-2024' },
    { canonical: 'UPSTREAM_TRANSPORT', category: 'UPSTREAM_TRANSPORT', factorCode: 'IN-ROAD-FREIGHT-HGV-2024' },
    { canonical: 'BUSINESS_TRAVEL_AIR', category: 'BUSINESS_TRAVEL_AIR', factorCode: 'IN-AIR-DOM-ECONOMY-2024' },
    { canonical: 'WASTE_DISPOSAL', category: 'WASTE_DISPOSAL', factorCode: 'IN-HAZ-WASTE-LANDFILL-2024' },
  ];
  
  console.log('\n=== VERIFICATION ===\n');
  
  for (const act of benchmarkActivities) {
    const catResult = await pool.query(`
      SELECT ac.*, ef.factor_code, ef.factor_value, ef.unit_numerator, ef.unit_denominator, ef.geography, ef.effective_from, ef.is_active
      FROM activity_categories ac
      LEFT JOIN emission_factors ef ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = $1
    `, [act.category]);
    
    if (catResult.rows.length > 0) {
      const row = catResult.rows[0];
      const match = row.factor_code === act.factorCode ? '✓' : '✗';
      console.log(`\n${match} ${act.canonical} -> ${act.category}`);
      console.log(`  Factor: ${row.factor_code} | Value: ${row.factor_value} ${row.unit_numerator}/${row.unit_denominator} | Geo: ${row.geography} | Active: ${row.is_active}`);
    } else {
      console.log(`\n✗ ${act.canonical} -> ${act.category} MISSING!`);
    }
  }
  
  await pool.end();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});