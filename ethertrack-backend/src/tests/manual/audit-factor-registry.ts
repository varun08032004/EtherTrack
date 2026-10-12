import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  console.log('=== EMISSION FACTOR REGISTRY AUDIT ===\n');
  
  // 1. Check emission_factors table
  console.log('1. EMISSION_FACTORS TABLE');
  const factors = await pool.query(`
    SELECT 
      ef.factor_id,
      ef.factor_code,
      ef.name,
      ef.category,
      ef.sub_category,
      ef.factor_value,
      ef.unit_numerator,
      ef.unit_denominator,
      ef.ghg_scope,
      ef.geography,
      ef.region,
      ef.sector,
      ef.source,
      ef.source_version,
      ef.source_document_url,
      ef.effective_from,
      ef.effective_to,
      ef.uncertainty_pct,
      ef.quality_rating,
      ef.is_active,
      ef.is_custom,
      ef.created_by
    FROM emission_factors ef
    ORDER BY ef.factor_code, ef.effective_from
  `);
  console.log(`Total factors: ${factors.rows.length}`);
  for (const f of factors.rows) {
    console.log(`  - ${f.factor_code} (${f.factor_id}) | ${f.name} | value: ${f.factor_value} ${f.unit_numerator}/${f.unit_denominator} | scope: ${f.ghg_scope} | geo: ${f.geography} | eff: ${f.effective_from} to ${f.effective_to} | active: ${f.is_active} | custom: ${f.is_custom}`);
  }
  
  // 2. Check activity_categories
  console.log('\n2. ACTIVITY_CATEGORIES TABLE');
  const categories = await pool.query(`
    SELECT * FROM activity_categories ORDER BY category_code
  `);
  console.log(`Total categories: ${categories.rows.length}`);
  for (const c of categories.rows) {
    console.log(`  - ${c.category_code} | suggested_factor: ${c.suggested_factor_id} | template: ${c.template_id} | ghg_scope: ${c.ghg_scope} | unit_numerator: ${c.unit_numerator} | unit_denominator: ${c.unit_denominator} | factor_code: ${c.factor_code}`);
  }
  
  // 3. Check factor versions
  console.log('\n3. EMISSION_FACTOR_VERSIONS TABLE');
  const versions = await pool.query(`
    SELECT 
      efv.version_id,
      efv.factor_id,
      efv.factor_value,
      efv.unit_numerator,
      efv.unit_denominator,
      efv.effective_from,
      efv.effective_to,
      efv.change_reason
    FROM emission_factor_versions efv
    ORDER BY efv.factor_id, efv.effective_from
  `);
  console.log(`Total versions: ${versions.rows.length}`);
  for (const v of versions.rows) {
    console.log(`  - version ${v.version_id} for factor ${v.factor_id} | value: ${v.factor_value} ${v.unit_numerator}/${v.unit_denominator} | eff: ${v.effective_from} to ${v.effective_to}`);
  }
  
  // 4. Check methodology_templates
  console.log('\n4. METHODOLOGY_TEMPLATES TABLE');
  const methodologies = await pool.query(`
    SELECT * FROM methodology_templates ORDER BY template_code
  `);
  console.log(`Total methodologies: ${methodologies.rows.length}`);
  for (const m of methodologies.rows) {
    console.log(`  - ${m.template_code} v${m.version} (${m.template_id}) | ${m.standard_body}`);
  }
  
  // 5. Check specific activities needed for benchmark
  console.log('\n5. BENCHMARK ACTIVITY LOOKUP');
  const benchmarkActivities = [
    'GRID_ELECTRICITY',
    'DIESEL_COMBUSTION', 
    'LPG_COMBUSTION',
    'UPSTREAM_TRANSPORT',
    'BUSINESS_TRAVEL_AIR',
    'WASTE_DISPOSAL'
  ];
  
  for (const act of benchmarkActivities) {
    console.log(`\n  === ${act} ===`);
    
    // Check activity category
    const cat = await pool.query(`
      SELECT * FROM activity_categories WHERE category_code = $1
    `, [act]);
    if (cat.rows.length > 0) {
      console.log(`  Category found: ${cat.rows[0].category_code} | suggested_factor: ${cat.rows[0].suggested_factor_id} | template: ${cat.rows[0].template_id} | scope: ${cat.rows[0].scope}`);
    } else {
      console.log(`  NO CATEGORY FOUND for ${act}`);
    }
    
    // Check factors that might match
    const matchingFactors = await pool.query(`
      SELECT ef.*, ac.category_code as activity_category
      FROM emission_factors ef
      LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = $1
         OR ef.factor_code ILIKE $2
         OR ef.name ILIKE $2
      ORDER BY ef.factor_code
    `, [act, `%${act.replace('_', ' ')}%`]);
    
    if (matchingFactors.rows.length > 0) {
      console.log(`  Matching factors:`);
      for (const f of matchingFactors.rows) {
        console.log(`    - ${f.factor_code} (${f.factor_id}) | ${f.name} | value: ${f.factor_value} ${f.unit_numerator}/${f.unit_denominator} | scope: ${f.ghg_scope} | geo: ${f.geography} | eff: ${f.effective_from} to ${f.effective_to} | active: ${f.is_active}`);
      }
    } else {
      console.log(`  NO MATCHING FACTORS found`);
    }
  }
  
  // 6. Check factor resolution logic for a specific case
  console.log('\n6. FACTOR RESOLUTION SIMULATION FOR GRID_ELECTRICITY');
  const gridSim = await pool.query(`
    SELECT 
      ef.factor_id,
      ef.factor_code,
      ef.name,
      ef.category,
      ef.sub_category,
      ef.factor_value,
      ef.unit_numerator,
      ef.unit_denominator,
      ef.ghg_scope,
      ef.geography,
      ef.region,
      ef.sector,
      ef.source,
      ef.source_version,
      ef.source_document_url,
      ef.effective_from,
      ef.effective_to,
      ef.uncertainty_pct,
      ef.quality_rating,
      ef.is_active,
      ef.is_custom,
      ef.created_by,
      efv.version_id as factor_version_id,
      efv.factor_value as version_factor_value,
      efv.unit_numerator as version_unit_numerator,
      efv.unit_denominator as version_unit_denominator,
      efv.effective_from as version_effective_from,
      efv.effective_to as version_effective_to,
      efv.change_reason,
      mt.template_code as methodology_code,
      mt.version as methodology_version,
      mt.standard_body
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
      AND ef.sector = $5 
      AND mt.template_code = $6
      AND (ef.is_custom = FALSE OR ef.created_by = $7)
    ORDER BY 
      efv.version_id DESC NULLS LAST,
      ef.source_version DESC NULLS LAST,
      ef.effective_from DESC
  `, ['PURCHASED_ELECTRICITY', 2, 'INDIA', '2024-08-15', 'ALL', '2015', '00000000-0000-0000-0000-000000000001']);
  
  console.log(`Results: ${gridSim.rows.length}`);
  for (const r of gridSim.rows) {
    console.log(`  - ${r.factor_code} | ${r.name} | value: ${r.factor_value} ${r.unit_numerator}/${r.unit_denominator} | scope: ${r.ghg_scope} | geo: ${r.geography} | eff: ${r.effective_from} to ${r.effective_to} | active: ${r.is_active} | custom: ${r.is_custom} | ver: ${r.factor_version_id}`);
  }
  
  if (gridSim.rows.length === 0) {
    console.log('  NO RESULTS - checking without methodology constraint...');
    const gridSim2 = await pool.query(`
      SELECT 
        ef.factor_id,
        ef.factor_code,
        ef.name,
        ef.category,
        ef.sub_category,
        ef.factor_value,
        ef.unit_numerator,
        ef.unit_denominator,
        ef.ghg_scope,
        ef.geography,
        ef.region,
        ef.sector,
        ef.source,
        ef.source_version,
        ef.effective_from,
        ef.effective_to,
        ef.is_active
      FROM emission_factors ef
      LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
      WHERE ac.category_code = $1
        AND ef.ghg_scope = $2
        AND (ef.geography = $3 OR ef.geography = 'GLOBAL')
        AND ef.is_active = TRUE
        AND ef.effective_from <= $4
        AND (ef.effective_to IS NULL OR ef.effective_to >= $4)
        AND ef.sector = $5
      ORDER BY 
        ef.effective_from DESC
    `, ['PURCHASED_ELECTRICITY', 2, 'INDIA', '2024-08-15', 'ALL']);
    console.log(`Results without methodology: ${gridSim2.rows.length}`);
    for (const r of gridSim2.rows) {
      console.log(`  - ${r.factor_code} | ${r.name} | value: ${r.factor_value} ${r.unit_numerator}/${r.unit_denominator} | scope: ${r.ghg_scope} | geo: ${r.geography} | sector: ${r.sector} | eff: ${r.effective_from} to ${r.effective_to} | active: ${r.is_active}`);
    }
    
    if (gridSim2.rows.length === 0) {
      console.log('  Still no results - checking without sector constraint...');
      const gridSim3 = await pool.query(`
        SELECT 
          ef.factor_id,
          ef.factor_code,
          ef.name,
          ef.category,
          ef.sub_category,
          ef.factor_value,
          ef.unit_numerator,
          ef.unit_denominator,
          ef.ghg_scope,
          ef.geography,
          ef.region,
          ef.sector,
          ef.source,
          ef.effective_from,
          ef.effective_to,
          ef.is_active
        FROM emission_factors ef
        LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
        WHERE ac.category_code = $1
          AND ef.ghg_scope = $2
          AND (ef.geography = $3 OR ef.geography = 'GLOBAL')
          AND ef.is_active = TRUE
          AND ef.effective_from <= $4
          AND (ef.effective_to IS NULL OR ef.effective_to >= $4)
      `, ['PURCHASED_ELECTRICITY', 2, 'INDIA', '2024-08-15']);
      console.log(`Results without sector: ${gridSim3.rows.length}`);
      for (const r of gridSim3.rows) {
        console.log(`  - ${r.factor_code} | ${r.name} | value: ${r.factor_value} ${r.unit_numerator}/${r.unit_denominator} | scope: ${r.ghg_scope} | geo: ${r.geography} | sector: ${r.sector} | eff: ${r.effective_from} to ${r.effective_to} | active: ${r.is_active}`);
      }
    }
  }
  
  await pool.end();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});