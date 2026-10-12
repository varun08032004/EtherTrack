require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  try {
    // Test the exact query that findCandidateFactors runs for DIESEL_COMBUSTION
    const activityType = 'DIESEL_COMBUSTION';
    const categoryCode = 'STATIONARY_COMBUSTION_DIESEL';
    const geography = 'IN';
    const scope = 1;
    const calculationDate = '2024-08-18';
    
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
          AND ef.geography = $3
          AND ef.is_active = TRUE
          AND ef.effective_from <= $4
          AND (ef.effective_to IS NULL OR ef.effective_to >= $4)
    `;
    
    const params = ['STATIONARY_COMBUSTION_DIESEL', 1, 'IN', '2024-08-18'];
    const { rows } = await pool.query(sql, params);
    console.log('Rows found:', rows.length);
    rows.forEach(r => console.log(r.factorCode, r.category, r.geography, r.ghg_scope, r.source, r.factorVersionId));
  } catch(e) { console.error(e); }
  await pool.end();
}

check();