import 'dotenv/config';
import { pool } from '../../db/pool.js';
import { v4 as uuidv4 } from 'uuid';

async function main() {
  console.log('=== Adding gas volume units ===\n');
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Add SCM unit
    console.log('Adding SCM unit...');
    await client.query(`
      INSERT INTO units (unit_id, unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, decimal_places, scientific_notation, is_active, description)
      VALUES ($1, 'SCM', 'Standard Cubic Meter', 'SCM', 'VOLUME', 'SI', NULL, 1.0, 0.0, FALSE, FALSE, 0, FALSE, TRUE, 'Standard cubic meter at 15°C, 1 atm')
      ON CONFLICT (unit_code) DO NOTHING
    `, [uuidv4()]);
    
    // Add Nm³ unit
    console.log('Adding Nm³ unit...');
    await client.query(`
      INSERT INTO units (unit_id, unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, decimal_places, scientific_notation, is_active, description)
      VALUES ($1, 'Nm³', 'Normal Cubic Meter', 'Nm³', 'VOLUME', 'SI', NULL, 1.0, 0.0, FALSE, FALSE, 0, FALSE, TRUE, 'Normal cubic meter at 0°C, 1 atm')
      ON CONFLICT (unit_code) DO NOTHING
    `, [uuidv4()]);
    
    // Add Nm3 unit (ASCII variant)
    console.log('Adding Nm3 unit...');
    await client.query(`
      INSERT INTO units (unit_id, unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, decimal_places, scientific_notation, is_active, description)
      VALUES ($1, 'Nm3', 'Normal Cubic Meter', 'Nm3', 'VOLUME', 'SI', NULL, 1.0, 0.0, FALSE, FALSE, 0, FALSE, TRUE, 'Normal cubic meter at 0°C, 1 atm (ASCII)')
      ON CONFLICT (unit_code) DO NOTHING
    `, [uuidv4()]);
    
    // Add aliases
    const scmUnit = await client.query(`SELECT unit_id FROM units WHERE unit_code = 'SCM'`);
    const nm3Unit = await client.query(`SELECT unit_id FROM units WHERE unit_code = 'Nm³'`);
    const nm3asciiUnit = await client.query(`SELECT unit_id FROM units WHERE unit_code = 'Nm3'`);
    
    if (scmUnit.rows[0]) {
      await client.query(`
        INSERT INTO unit_aliases (alias_id, unit_id, alias)
        VALUES ($1, $2, 'scm')
        ON CONFLICT DO NOTHING
      `, [uuidv4(), scmUnit.rows[0].unit_id]);
      await client.query(`
        INSERT INTO unit_aliases (alias_id, unit_id, alias)
        VALUES ($1, $2, 'standard cubic meter')
        ON CONFLICT DO NOTHING
      `, [uuidv4(), scmUnit.rows[0].unit_id]);
    }
    
    if (nm3Unit.rows[0]) {
      await client.query(`
        INSERT INTO unit_aliases (alias_id, unit_id, alias)
        VALUES ($1, $2, 'nm3')
        ON CONFLICT DO NOTHING
      `, [uuidv4(), nm3Unit.rows[0].unit_id]);
    }
    
    if (nm3asciiUnit.rows[0]) {
      await client.query(`
        INSERT INTO unit_aliases (alias_id, unit_id, alias)
        VALUES ($1, $2, 'nm3')
        ON CONFLICT DO NOTHING
      `, [uuidv4(), nm3asciiUnit.rows[0].unit_id]);
    }
    
    await client.query('COMMIT');
    console.log('\n✅ Gas volume units added successfully!');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(console.error);