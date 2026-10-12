import 'dotenv/config';
import { pool } from '../../db/pool.js';
import { v4 as uuidv4 } from 'uuid';

async function main() {
  // First, check if meter (m) unit exists and get its ID
  const meterResult = await pool.query('SELECT unit_id FROM units WHERE unit_code = \'m\'');
  const meterUnitId = meterResult.rows[0]?.unit_id;
  console.log('Meter unit ID:', meterUnitId);
  
  // Add pkm (passenger-kilometer)
  await pool.query(`
    INSERT INTO units (unit_id, unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, decimal_places, scientific_notation, description, source, source_version, source_document_url, uncertainty_pct, quality_rating, created_by, created_at, updated_at, is_active)
    VALUES 
      ($1, 'pkm', 'Passenger Kilometer', 'pkm', 'DISTANCE', 'SI', $2, 1000.000000000000000, 0.000000000000000, false, false, 3, false, 'Passenger kilometer - 1000 passenger meters', 'SI', '2019', null, null, null, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20', NOW(), NOW(), true),
      ($3, 'tkm', 'Tonne Kilometer', 'tkm', 'DISTANCE', 'SI', $4, 1000.000000000000000, 0.000000000000000, false, false, 3, false, 'Tonne kilometer - 1000 tonne meters', 'SI', '2019', null, null, null, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20', NOW(), NOW(), true)
    ON CONFLICT (unit_code) DO UPDATE SET
      name = EXCLUDED.name,
      symbol = EXCLUDED.symbol,
      dimension = EXCLUDED.dimension,
      system = EXCLUDED.system,
      base_unit_id = EXCLUDED.base_unit_id,
      multiplier_to_base = EXCLUDED.multiplier_to_base,
      offset_value = EXCLUDED.offset_value,
      is_base_unit = EXCLUDED.is_base_unit,
      is_custom = EXCLUDED.is_custom,
      decimal_places = EXCLUDED.decimal_places,
      scientific_notation = EXCLUDED.scientific_notation,
      description = EXCLUDED.description,
      source = EXCLUDED.source,
      source_version = EXCLUDED.source_version,
      source_document_url = EXCLUDED.source_document_url,
      uncertainty_pct = EXCLUDED.uncertainty_pct,
      quality_rating = EXCLUDED.quality_rating,
      updated_at = NOW()
  `, [uuidv4(), meterUnitId, uuidv4(), meterUnitId]);
  console.log('Added pkm and tkm units');
  
  const result = await pool.query('SELECT unit_code, dimension FROM units WHERE is_active = TRUE ORDER BY unit_code');
  console.log('Units:', result.rows.map(r => r.unit_code + ' -> ' + r.dimension).join(', '));
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });