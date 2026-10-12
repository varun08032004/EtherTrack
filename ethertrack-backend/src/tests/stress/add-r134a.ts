import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  console.log('Adding REFRIGERANT_R134A...');
  await pool.query(`
    INSERT INTO emission_factors (
      factor_code, name, description, category, sub_category,
      factor_value, unit_numerator, unit_denominator, ghg_scope,
      geography, region, sector, source, source_version, source_document_url,
      effective_from, effective_to, uncertainty_pct, quality_rating,
      is_active, is_custom, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
    ON CONFLICT (factor_code) DO UPDATE SET
      factor_value = EXCLUDED.factor_value,
      unit_numerator = EXCLUDED.unit_numerator,
      unit_denominator = EXCLUDED.unit_denominator,
      ghg_scope = EXCLUDED.ghg_scope,
      geography = EXCLUDED.geography,
      region = EXCLUDED.region,
      sector = EXCLUDED.sector,
      source = EXCLUDED.source,
      source_version = EXCLUDED.source_version,
      source_document_url = EXCLUDED.source_document_url,
      effective_from = EXCLUDED.effective_from,
      effective_to = EXCLUDED.effective_to,
      uncertainty_pct = EXCLUDED.uncertainty_pct,
      quality_rating = EXCLUDED.quality_rating,
      is_active = EXCLUDED.is_active,
      is_custom = EXCLUDED.is_custom
    RETURNING factor_id
  `, ['REFRIGERANT_R134A_IPCC_2006', 'Refrigerant R-134a - IPCC 2006', 'Emission factor for Refrigerant R-134a - IPCC 2006', 'FUGITIVE', '', 1430, 'kgCO2e', 'kg', 1, 'GLOBAL', null, 'ALL', 'IPCC_2006', '2006', '', '2006-01-01', null, 5, 'B', true, false, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
  
  console.log('✅ REFRIGERANT_R134A added');
  await pool.end();
}

main().catch(console.error);