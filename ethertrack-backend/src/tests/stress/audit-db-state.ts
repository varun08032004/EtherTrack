import 'dotenv/config';
import { pool, safeQuery } from '../../db/pool.js';

async function main() {
  console.log('=== DATABASE STATE AUDIT ===\n');
  
  try {
    // Factors
    const factors = await safeQuery('SELECT COUNT(*) FROM emission_factors WHERE is_active = true');
    console.log(`Active emission factors: ${factors.rows[0].count}`);
    
    // Methodologies
    const methods = await safeQuery('SELECT COUNT(*) FROM methodology_templates');
    console.log(`Methodology templates: ${methods.rows[0].count}`);
    
    // Units
    const units = await safeQuery('SELECT COUNT(*) FROM units WHERE is_active = true');
    console.log(`Active units: ${units.rows[0].count}`);
    
    // Activity categories
    const cats = await safeQuery('SELECT COUNT(*) FROM activity_categories');
    console.log(`Activity categories: ${cats.rows[0].count}`);
    
    // Emission calculations
    const calcs = await safeQuery('SELECT COUNT(*) FROM emission_calculations');
    console.log(`Emission calculations: ${calcs.rows[0].count}`);
    
    // File ingestion jobs
    const jobs = await safeQuery('SELECT COUNT(*) FROM file_ingestion_jobs');
    console.log(`File ingestion jobs: ${jobs.rows[0].count}`);
    
    // File ingestion row results
    const rows = await safeQuery('SELECT COUNT(*) FROM file_ingestion_row_results');
    console.log(`File ingestion row results: ${rows.rows[0].count}`);
    
    // GHG Ledger
    try {
    const ledger = await safeQuery('SELECT COUNT(*) FROM ghg_ledger');
    console.log(`GHG Ledger entries: ${ledger.rows[0].count}`);
  } catch (e) {
    console.log('GHG Ledger: TABLE NOT FOUND');
  }
    
    // Review queue (if exists)
    try {
      const review = await safeQuery('SELECT COUNT(*) FROM ingestion_review_queue');
      console.log(`Review queue items: ${review.rows[0].count}`);
    } catch (e) {
      console.log('Review queue table: NOT FOUND or different name');
    }
    
// Factor detail for newly added ones
  console.log('\n=== NEWLY ADDED FACTORS ===');
  const newFactors = await safeQuery(`
    SELECT factor_code, factor_value, unit_numerator, unit_denominator, geography, source, source_version, 
           source_document_url, effective_from, effective_to, category, sub_category,
           uncertainty_pct, quality_rating, is_active, is_custom
    FROM emission_factors 
    WHERE factor_code IN (
      'REFRIGERANT_R134A_IPCC_2006',
      'PURCHASED_HEAT_IN_2024',
      'PURCHASED_GOODS_IN_2024',
      'EMPLOYEE_COMMUTING_IN_2024',
      'IN-STEAM-PURCHASED-2024'
    )
    ORDER BY factor_code
  `);
  for (const f of newFactors.rows) {
    console.log(`  ${f.factor_code}: ${f.factor_value} ${f.unit_numerator}/${f.unit_denominator} | ${f.geography} | ${f.source} v${f.source_version} | ${f.category}/${f.sub_category} | ${f.effective_from} to ${f.effective_to} | unc: ${f.uncertainty_pct}% | qual: ${f.quality_rating} | active: ${f.is_active} | custom: ${f.is_custom}`);
    if (f.source_document_url) console.log(`    URL: ${f.source_document_url}`);
  }
    
    // Activity categories for these
    console.log('\n=== ACTIVITY CATEGORIES ===');
    const acats = await safeQuery(`
      SELECT category_code, name, suggested_factor_id, template_id, ghg_scope
      FROM activity_categories 
      WHERE category_code IN (
        'REFRIGERANT_R134A', 'PURCHASED_HEAT', 'PURCHASED_GOODS_SERVICES', 
        'EMPLOYEE_COMMUTING', 'PURCHASED_STEAM'
      )
      ORDER BY category_code
    `);
    for (const c of acats.rows) {
      console.log(`  ${c.category_code}: ${c.name} | scope: ${c.ghg_scope} | factor: ${c.suggested_factor_id} | template: ${c.template_id}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch(console.error);