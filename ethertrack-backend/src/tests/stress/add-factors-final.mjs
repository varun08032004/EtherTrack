import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  console.log('=== Adding missing factors ===');
  
  // Add REFRIGERANT_R134A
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
  
  // PURCHASED_HEAT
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
  `, ['PURCHASED_HEAT_IN_2024', 'Purchased Heat (India 2024)', 'Emission factor for Purchased Heat (India 2024)', 'FUEL_COMBUSTION', '', 0.00011, 'tCO2', 'kg', 2, 'INDIA', 'NATIONAL', 'ENERGY', 'CEA_V20_0', '2024', '', '2024-01-01', null, 5, 'B', true, false, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
  console.log('✅ PURCHASED_HEAT added');

  // PURCHASED_GOODS_SERVICES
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
  `, ['PURCHASED_GOODS_IN_2024', 'Purchased Goods & Services (India 2024)', 'Emission factor for Purchased Goods & Services (India 2024)', 'FUEL_COMBUSTION', '', 0.001, 'tCO2e', 'INR', 3, 'INDIA', 'NATIONAL', 'INDUSTRY', 'DEFRA_2024', '2024', '', '2024-01-01', null, 5, 'B', true, false, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
  console.log('✅ PURCHASED_GOODS_SERVICES added');

  // EMPLOYEE_COMMUTING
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
  `, ['EMPLOYEE_COMMUTING_IN_2024', 'Employee Commuting Average (India 2024)', 'Emission factor for Employee Commuting Average (India 2024)', 'TRANSPORT', '', 0.0001, 'tCO2e', 'pkm', 3, 'INDIA', 'NATIONAL', 'TRANSPORT', 'MoRTH', '2024', '', '2024-01-01', null, 5, 'B', true, false, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
  console.log('✅ EMPLOYEE_COMMUTING added');

  // Add activity categories
  await pool.query(`
    INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
    SELECT $1, 'PURCHASED_HEAT', ef.factor_id, mt.template_id, 2
    FROM emission_factors ef
    CROSS JOIN methodology_templates mt
    WHERE ef.factor_code = 'PURCHASED_HEAT_IN_2024'
      AND mt.template_code = 'GHG_PROTOCOL_CORPORATE'
    ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
  `, [require('crypto').randomUUID()]);
  console.log('✅ PURCHASED_HEAT category added');

  const { pool } = await import('./db/pool.js');
  const { v4: uuidv4 } = await import('crypto');
  
  await pool.query(`
    INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
    SELECT $1, 'PURCHASED_GOODS_SERVICES', ef.factor_id, mt.template_id, 3
    FROM emission_factors ef
    CROSS JOIN methodology_templates mt
    WHERE ef.factor_code = 'PURCHASED_GOODS_IN_2024'
      AND mt.template_code = 'GHG_PROTOCOL_CORPORATE'
    ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
  `, [require('crypto').randomUUID()]);
  console.log('✅ PURCHASED_GOODS_SERVICES category added');

  await pool.query(`
    INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
    SELECT $1, 'EMPLOYEE_COMMUTING', ef.factor_id, mt.template_id, 3
    FROM emission_factors ef
    CROSS JOIN methodology_templates mt
    WHERE ef.factor_code = 'EMPLOYEE_COMMUTING_IN_2024'
      AND mt.template_code = 'GHG_PROTOCOL_CORPORATE'
    ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
  `, [require('crypto').randomUUID()]);
  console.log('✅ EMPLOYEE_COMMUTING category added');

  console.log('\n✅ All missing factors added successfully!');
  process.exit(0);
}

main().catch(console.error);