const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Fix R134A factor unit inconsistency
    const result1 = await client.query(`
      UPDATE emission_factors
      SET 
          factor_value = '1.43000000',
          unit_numerator = 'tCO2e',
          unit_denominator = 'kg',
          updated_at = NOW()
      WHERE factor_code = 'REFRIGERANT_R134A_IPCC_2006'
      RETURNING factor_code, factor_value, unit_numerator, unit_denominator
    `);
    console.log('Updated emission_factors:', result1.rows);
    
    // Also update the factor version
    const result2 = await client.query(`
      UPDATE emission_factor_versions
      SET 
          factor_value = '1.43000000',
          unit_numerator = 'tCO2e',
          unit_denominator = 'kg'
      WHERE factor_id = (
          SELECT factor_id FROM emission_factors WHERE factor_code = 'REFRIGERANT_R134A_IPCC_2006'
      )
      RETURNING version_id, factor_value, unit_numerator, unit_denominator
    `);
    console.log('Updated emission_factor_versions:', result2.rows);
    
    // Verify the fix
    const result3 = await client.query(`
      SELECT factor_code, factor_value, unit_numerator, unit_denominator
      FROM emission_factors
      WHERE factor_code LIKE 'REFRIGERANT%'
    `);
    console.log('\nRefrigerant factors after fix:');
    result3.rows.forEach(r => console.log('  ', r));
    
    await client.query('COMMIT');
    console.log('\nMigration applied successfully!');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', e);
  } finally {
    client.release();
    pool.end();
  }
}

main().catch(e => { console.error(e); pool.end(); });