const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function checkFactorsByCategory() {
  console.log('Checking factors by category...');
  
  try {
    // Check factors for PURCHASED_ELECTRICITY category
    const electricResult = await pool.query(`
      SELECT ef.factor_code, ef.factor_value, ef.unit_numerator, ef.unit_denominator, ef.ghg_scope, ac.category_code
      FROM emission_factors ef
      LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = 'PURCHASED_ELECTRICITY'
        AND ef.is_active = TRUE
    `);
    console.log('\nPURCHASED_ELECTRICITY factors:');
    electricResult.rows.forEach(row => console.log('  ', row));
    
    // Check factors for STATIONARY_COMBUSTION_DIESEL category
    const dieselResult = await pool.query(`
      SELECT ef.factor_code, ef.factor_value, ef.unit_numerator, ef.unit_denominator, ef.ghg_scope, ac.category_code
      FROM emission_factors ef
      LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = 'STATIONARY_COMBUSTION_DIESEL'
        AND ef.is_active = TRUE
    `);
    console.log('\nSTATIONARY_COMBUSTION_DIESEL factors:');
    dieselResult.rows.forEach(row => console.log('  ', row));
    
    // Check factors for BUSINESS_TRAVEL_AIR category
    const airResult = await pool.query(`
      SELECT ef.factor_code, ef.factor_value, ef.unit_numerator, ef.unit_denominator, ef.ghg_scope, ac.category_code
      FROM emission_factors ef
      LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = 'BUSINESS_TRAVEL_AIR'
        AND ef.is_active = TRUE
    `);
    console.log('\nBUSINESS_TRAVEL_AIR factors:');
    airResult.rows.forEach(row => console.log('  ', row));
    
    // Check factors for STATIONARY_COMBUSTION_LPG category
    const lpgResult = await pool.query(`
      SELECT ef.factor_code, ef.factor_value, ef.unit_numerator, ef.unit_denominator, ef.ghg_scope, ac.category_code
      FROM emission_factors ef
      LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = 'STATIONARY_COMBUSTION_LPG'
        AND ef.is_active = TRUE
    `);
    console.log('\nSTATIONARY_COMBUSTION_LPG factors:');
    lpgResult.rows.forEach(row => console.log('  ', row));
    
    // Check all activity_categories
    const catResult = await pool.query(`
      SELECT category_code, name, suggested_factor_id
      FROM activity_categories
      WHERE is_active = TRUE
      ORDER BY category_code
    `);
    console.log('\nAll activity categories:');
    catResult.rows.forEach(row => console.log('  ', row));
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await pool.end();
  }
}

checkFactorsByCategory();