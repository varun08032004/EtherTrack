import 'dotenv/config';
import { pool } from '../../db/pool.js';
import { v4 as uuidv4 } from 'uuid';

async function main() {
  console.log('=== Adding missing factors to database ===\n');
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Helper to insert factor
    // Get GHG_PROTOCOL_CORPORATE template_id
    const ghgTemplate = await client.query("SELECT template_id FROM methodology_templates WHERE template_code = 'GHG_PROTOCOL_CORPORATE'");
    const ghgTemplateId = ghgTemplate.rows[0]?.template_id;
    console.log('GHG_PROTOCOL_CORPORATE template_id:', ghgTemplateId);
    
    async function addFactor(factorCode, name, value, unitNum, unitDenom, scope, geography, region, sector, source, sourceVersion, sourceDoc, effectiveFrom, effectiveTo, uncertainty, quality, isActive, isCustom, methodologyId, methodologyVersion, categoryCode, categoryName) {
      // Insert emission factor
      const result = await client.query(`
        INSERT INTO emission_factors (
          factor_id, factor_code, name, description, category, sub_category,
          factor_value, unit_numerator, unit_denominator, ghg_scope,
          geography, region, sector, source, source_version, source_document_url,
          effective_from, effective_to, uncertainty_pct, quality_rating,
          is_active, is_custom, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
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
      `, [uuidv4(), factorCode, name, `Emission factor for ${name}`, 'FUGITIVE', '', value, unitNum, unitDenom, 
          scope, geography, region, sector, source, sourceVersion, sourceDoc, effectiveFrom, effectiveTo, uncertainty, quality, true, false, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
      
      const factorId = result.rows[0]?.factor_id;
      if (!factorId) {
        // Get existing factor_id
        const existing = await client.query('SELECT factor_id FROM emission_factors WHERE factor_code = $1', [factorCode]);
        const factorId2 = existing.rows[0]?.factor_id;
        
        if (!factorId2) {
          throw new Error(`Failed to get factor_id for ${factorCode}`);
        }
        factorId = factorId2;
      }
      
      if (!factorId) {
        throw new Error(`Failed to get factor_id for ${factorCode}`);
      }
      
      // Insert factor version
      await client.query(`
        INSERT INTO emission_factor_versions (
          version_id, factor_id, factor_value, unit_numerator, unit_denominator,
          effective_from, effective_to, change_reason
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (version_id) DO NOTHING
      `, [uuidv4(), factorId, value, unitNum, unitDenom, '2024-01-01', null, 'Initial version']);
      
      // Link to activity category if provided
      if (categoryCode) {
        await client.query(`
          INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
        `, [uuidv4(), categoryCode, categoryName, factorId, ghgTemplateId, 1]);
      }
    }
    
    console.log('Adding REFRIGERANT_R134A...');
    await addFactor('REFRIGERANT_R134A_IPCC_2006', 'Refrigerant R-134a - IPCC 2006', 1430, 'kgCO2e', 'kg', 1, 'GLOBAL', null, 'ALL', 'IPCC_2006', '2006', '', '2006-01-01', null, 5, 'B', true, false, 'IPCC', '2006', 'REFRIGERANT_R134A', 'Refrigerant R-134a');
    
    console.log('Adding PURCHASED_HEAT...');
    await addFactor('PURCHASED_HEAT_IN_2024', 'Purchased Heat (India 2024)', 0.00011, 'tCO2', 'kg', 2, 'INDIA', 'NATIONAL', 'ENERGY', 'CEA_V20_0', '2024', '', '2024-01-01', null, 5, 'B', true, false, 'CEA', '2024', 'PURCHASED_HEAT', 'Purchased Heat');
    
    console.log('Adding PURCHASED_GOODS_SERVICES...');
    await addFactor('PURCHASED_GOODS_IN_2024', 'Purchased Goods & Services (India 2024)', 0.001, 'tCO2e', 'INR', 3, 'INDIA', 'NATIONAL', 'INDUSTRY', 'DEFRA_2024', '2024', '', '2024-01-01', null, 5, 'B', true, false, 'DEFRA', '2024', 'PURCHASED_GOODS_SERVICES', 'Purchased Goods & Services');
    
    console.log('Adding EMPLOYEE_COMMUTING (general)...');
    await addFactor('EMPLOYEE_COMMUTING_IN_2024', 'Employee Commuting Average (India 2024)', 0.0001, 'tCO2e', 'pkm', 3, 'INDIA', 'NATIONAL', 'TRANSPORT', 'DEFRA_2024', '2024', '', '2024-01-01', null, 5, 'B', true, false, 'DEFRA', '2024', 'EMPLOYEE_COMMUTING', 'Employee Commuting');
    
    // Add activity categories for missing ones
    console.log('Adding PURCHASED_HEAT category...');
    await client.query(`
      INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
      SELECT $1, 'PURCHASED_HEAT', 'Purchased Heat', ef.factor_id, mt.template_id, 2
      FROM emission_factors ef
      CROSS JOIN methodology_templates mt
      WHERE ef.factor_code = 'PURCHASED_HEAT_IN_2024'
        AND mt.template_code = 'GHG_PROTOCOL_CORPORATE'
      ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
    `, [uuidv4()]);
    
    console.log('Adding PURCHASED_GOODS_SERVICES category...');
    await client.query(`
      INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
      SELECT $1, 'PURCHASED_GOODS_SERVICES', 'Purchased Goods & Services', ef.factor_id, mt.template_id, 3
      FROM emission_factors ef
      CROSS JOIN methodology_templates mt
      WHERE ef.factor_code = 'PURCHASED_GOODS_IN_2024'
        AND mt.template_code = 'GHG_PROTOCOL_CORPORATE'
      ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
    `, [uuidv4()]);
    
    // Add activity category for EMPLOYEE_COMMUTING if not exists
    console.log('Adding EMPLOYEE_COMMUTING category...');
    await client.query(`
      INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
      SELECT $1, 'EMPLOYEE_COMMUTING', 'Employee Commuting', ef.factor_id, mt.template_id, 3
      FROM emission_factors ef
      CROSS JOIN methodology_templates mt
      WHERE ef.factor_code = 'EMPLOYEE_COMMUTING_IN_2024'
        AND mt.template_code = 'GHG_PROTOCOL_CORPORATE'
      ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
    `, [uuidv4()]);
    
    await client.query('COMMIT');
    console.log('\n✅ All missing factors added successfully!');
    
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