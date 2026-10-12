import 'dotenv/config';
import { pool } from '../../db/pool.js';
import { v4 as uuidv4 } from 'uuid';

async function main() {
  console.log('=== Adding Nm³ unit ===\n');
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Add Nm³ unit
    console.log('Adding Nm³ unit...');
    await client.query(`
      INSERT INTO units (unit_id, unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, decimal_places, scientific_notation, is_active, description)
      VALUES ($1, 'Nm³', 'Normal Cubic Meter', 'Nm³', 'VOLUME', 'SI', NULL, 1.0, 0.0, FALSE, FALSE, 0, FALSE, TRUE, 'Normal cubic meter at standard conditions')
      ON CONFLICT (unit_code) DO NOTHING
    `, [uuidv4()]);
    
    // Add alias
    const nm3Unit = await client.query(`SELECT unit_id FROM units WHERE unit_code = 'Nm³'`);
    if (nm3Unit.rows[0]) {
      await client.query(`
        INSERT INTO unit_aliases (alias_id, unit_id, alias)
        VALUES ($1, $2, 'Nm3')
        ON CONFLICT DO NOTHING
      `, [uuidv4(), nm3Unit.rows[0].unit_id]);
    }
    
    await client.query('COMMIT');
    console.log('\n✅ Nm³ unit added successfully!');
    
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