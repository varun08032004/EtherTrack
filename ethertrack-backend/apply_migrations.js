const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Apply migration 078
    console.log('Applying migration 078...');
    await client.query(`
      UPDATE emission_factors
      SET 
          factor_value = '1.43000000',
          unit_numerator = 'tCO2e',
          unit_denominator = 'kg',
          updated_at = NOW()
      WHERE factor_code = 'REFRIGERANT_R134A_IPCC_2006';

      -- Also update the factor version (no updated_at column in emission_factor_versions)
      UPDATE emission_factor_versions
      SET 
          factor_value = '1.43000000',
          unit_numerator = 'tCO2e',
          unit_denominator = 'kg'
      WHERE factor_id = (
          SELECT factor_id FROM emission_factors WHERE factor_code = 'REFRIGERANT_R134A_IPCC_2006'
      );
    `);
    
    // Record migration 078
    await client.query(`
      INSERT INTO schema_migrations (version, name, applied_at)
      VALUES ('078', 'fix_refrigerant_r134a_unit', NOW())
      ON CONFLICT (version) DO NOTHING
    `);
    console.log('Migration 078 applied');
    
    // Migration 079 - the index already exists, just record it
    await client.query(`
      INSERT INTO schema_migrations (version, name, applied_at)
      VALUES ('079', 'add_audit_log_created_at_index', NOW())
      ON CONFLICT (version) DO NOTHING
    `);
    console.log('Migration 079 recorded');
    
    await client.query('COMMIT');
    console.log('Migrations applied successfully');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', e);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(e => { console.error(e); pool.end(); });