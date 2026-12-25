const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function debugFactorQuery() {
  console.log('Debugging factor resolution query...\n');
  
  try {
    // Simulate the query for GRID_ELECTRICITY (electricity)
    const categoryCode = 'PURCHASED_ELECTRICITY';
    const scope = 2;
    const geography = 'INDIA';
    const calculationDate = '2024-01-31';
    
    console.log('Query parameters:');
    console.log('  categoryCode:', categoryCode);
    console.log('  scope:', scope);
    console.log('  geography:', geography);
    console.log('  calculationDate:', calculationDate);
    
    const sql = `
        SELECT 
            ef.factor_id as "factorId",
            ef.factor_code as "factorCode",
            ef.name,
            ef.description,
            ef.category,
            ef.sub_category as "subCategory",
            ef.factor_value as "factorValue",
            ef.unit_numerator as "unitNumerator",
            ef.unit_denominator as "unitDenominator",
            ef.ghg_scope as "ghgScope",
            ef.geography,
            ef.region,
            ef.sector,
            ef.source,
            ef.source_version as "sourceVersion",
            ef.source_document_url as "sourceDocumentUrl",
            ef.effective_from as "effectiveFrom",
            ef.effective_to as "effectiveTo",
            ef.uncertainty_pct as "uncertaintyPct",
            ef.quality_rating as "qualityRating",
            ef.is_active as "isActive",
            ef.is_custom as "isCustom",
            efv.version_id as "factorVersionId",
            efv.factor_value as "versionFactorValue",
            efv.unit_numerator as "versionUnitNumerator",
            efv.unit_denominator as "versionUnitDenominator",
            efv.effective_from as "versionEffectiveFrom",
            efv.effective_to as "versionEffectiveTo",
            efv.change_reason as "changeReason",
            mt.template_code as "methodologyCode",
            mt.version as "methodologyVersion",
            mt.standard_body as "standardBody"
        FROM emission_factors ef
        LEFT JOIN emission_factor_versions efv ON ef.factor_id = efv.factor_id
        LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
        LEFT JOIN methodology_templates mt ON mt.template_id = ac.template_id
        WHERE ac.category_code = $1
          AND ef.ghg_scope = $2
          AND (ef.geography = $3 OR ef.geography = 'GLOBAL')
          AND ef.is_active = TRUE
          AND ef.effective_from <= $4
          AND (ef.effective_to IS NULL OR ef.effective_to >= $4)
        ORDER BY 
            efv.version_id DESC NULLS LAST,
            ef.source_version DESC NULLS LAST,
            ef.effective_from DESC
    `;
    
    const params = [categoryCode, scope, geography, calculationDate];
    console.log('\nExecuting query with params:', params);
    
    const { rows } = await pool.query(sql, params);
    
    console.log('\nResults:');
    if (rows.length === 0) {
      console.log('  No results found!');
    } else {
      rows.forEach((row, i) => {
        console.log(`  Row ${i+1}:`);
        console.log('  factor_code:', row.factorCode);
        console.log('  factor_value:', row.factorValue);
        console.log('  unit_numerator:', row.unitNumerator);
        console.log('  unit_denominator:', row.unitDenominator);
        console.log('  ghg_scope:', row.ghgScope);
        console.log('  geography:', row.geography);
        console.log('  category_code:', row.category); // from activity_categories join
        console.log('  ---');
      });
    }
    
    // Also test for diesel
    console.log('\n\n=== Testing DIESEL_COMBUSTION (scope=1) ===');
    const dieselCategory = 'STATIONARY_COMBUSTION_DIESEL';
    const dieselScope = 1;
    const dieselDate = '2024-01-15';
    
    const dieselParams = [dieselCategory, 1, 'INDIA', '2024-01-15'];
    const dieselRows = await pool.query(sql, dieselParams);
    
    console.log('Diesel results:');
    dieselRows.rows.forEach((row, i) => {
      console.log(`  Row ${i+1}:`);
      console.log('  factor_code:', row.factorCode);
      console.log('  factor_value:', row.factorValue);
      console.log('  unit_denominator:', row.unitDenominator);
      console.log('  ghg_scope:', row.ghgScope);
      console.log('  ---');
    });
    
  } catch (error) {
    console.error('Error:', error.message);
    console.error(error.stack);
  } finally {
    await pool.end();
  }
}

debugFactorQuery();