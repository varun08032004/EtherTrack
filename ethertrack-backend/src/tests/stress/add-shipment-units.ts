import 'dotenv/config';
import { pool } from '../../db/pool.js';
import { v4 as uuidv4 } from 'uuid';

async function main() {
  console.log('=== Adding missing units ===\n');
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Add shipment unit
    console.log('Adding shipment unit...');
    await client.query(`
      INSERT INTO units (unit_id, unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, decimal_places, scientific_notation, is_active, description)
      VALUES ($1, 'shipment', 'Shipment', 'shipment', 'QUANTITY', 'SI', NULL, 1.0, 0.0, FALSE, FALSE, 0, FALSE, TRUE, 'Single shipment')
      ON CONFLICT (unit_code) DO NOTHING
    `, [uuidv4()]);
    
    // Add shipments unit
    console.log('Adding shipments unit...');
    await client.query(`
      INSERT INTO units (unit_id, unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, decimal_places, scientific_notation, is_active, description)
      VALUES ($1, 'shipments', 'Shipments', 'shipments', 'QUANTITY', 'SI', NULL, 1.0, 0.0, FALSE, FALSE, 0, FALSE, TRUE, 'Multiple shipments')
      ON CONFLICT (unit_code) DO NOTHING
    `, [uuidv4()]);
    
    // Add aliases
    const shipmentUnit = await client.query(`SELECT unit_id FROM units WHERE unit_code = 'shipment'`);
    const shipmentsUnit = await client.query(`SELECT unit_id FROM units WHERE unit_code = 'shipments'`);
    
    if (shipmentUnit.rows[0]) {
      await client.query(`
        INSERT INTO unit_aliases (alias_id, unit_id, alias)
        VALUES ($1, $2, 'shipment')
        ON CONFLICT DO NOTHING
      `, [uuidv4(), shipmentUnit.rows[0].unit_id]);
    }
    
    if (shipmentsUnit.rows[0]) {
      await client.query(`
        INSERT INTO unit_aliases (alias_id, unit_id, alias)
        VALUES ($1, $2, 'shipments')
        ON CONFLICT DO NOTHING
      `, [uuidv4(), shipmentsUnit.rows[0].unit_id]);
    }
    
    await client.query('COMMIT');
    console.log('\n✅ Units added successfully!');
    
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