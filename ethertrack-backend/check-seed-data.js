const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function checkData() {
  try {
    // Check emission factors
    const factors = await pool.query(`
      SELECT factor_code, factor_value, unit_numerator, unit_denominator, ghg_scope, source, is_active 
      FROM emission_factors 
      WHERE is_active = TRUE 
      ORDER BY factor_code
    `);
    console.log('EMISSION FACTORS:');
    factors.rows.forEach(row => console.log('  ', row));

    // Check activity categories
    const categories = await pool.query(`
      SELECT category_code, name, ghg_scope, suggested_factor_id
      FROM activity_categories 
      WHERE is_active = TRUE
      ORDER BY category_code
    `);
    console.log('\nACTIVITY CATEGORIES:');
    categories.rows.forEach(row => console.log('  ', row));

    // Check methodology templates
    const methodologies = await pool.query(`
      SELECT template_code, name, version, is_active
      FROM methodology_templates 
      WHERE is_active = TRUE
      ORDER BY template_code
    `);
    console.log('\nMETHODOLOGY TEMPLATES:');
    methodologies.rows.forEach(row => console.log('  ', row));

    // Check organizations
    const orgs = await pool.query(`
      SELECT org_id, name, plan
      FROM organizations 
      ORDER BY name
    `);
    console.log('\nORGANIZATIONS:');
    orgs.rows.forEach(row => console.log('  ', row));

    // Check units
    const units = await pool.query(`
      SELECT unit_code, unit_name, dimension, base_unit_id
      FROM units 
      ORDER BY unit_code
    `);
    console.log('\nUNITS:');
    units.rows.forEach(row => console.log('  ', row));

    // Check unit conversions
    const conversions = await pool.query(`
      SELECT from_unit, to_unit, multiplier, methodology, version
      FROM unit_conversions 
      ORDER BY from_unit, to_unit
    `);
    console.log('\nUNIT CONVERSIONS:');
    conversions.rows.forEach(row => console.log('  ', row));

  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    pool.end();
  }
}

checkData();