#!/usr/bin/env node
// Migration script: Migrate SERVER_EF factors to database with proper versioning
// Run with: node scripts/migrate-server-ef-factors.js

require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// SERVER_EF factors from routes/emissions.js (tCO2 per unit)
const SERVER_EF = {
  'Electricity India Location (kWh)': 0.000727,
  'Grid Electricity PAT (kWh)': 0.000727,
  'T&D Losses India (kWh)': 0.000073,
  'Diesel (L)': 2.68,
  'Petrol (L)': 2.31,
  'Natural Gas (m3)': 2.02,
  'Coal (kg)': 2.42,
  'LPG (kg)': 2.98,
  'Furnace Oil (L)': 3.18,
  'Refrigerant R-410A (kg)': 2088,
  'Refrigerant R-22 (kg)': 1810,
  'Refrigerant R-32 (kg)': 675,
};

// Map SERVER_EF activity names to DB factor codes and metadata
const EF_MAPPING = {
  'Electricity India Location (kWh)': {
    factorCode: 'ELEC_GRID_IN_CEA_2024',
    name: 'India Grid Electricity - CEA V20.0 (FY 2023-24)',
    category: 'ELECTRICITY',
    subCategory: 'GRID',
    factorValue: 0.000727,
    unitNumerator: 'tCO2',
    unitDenominator: 'kWh',
    ghgScope: 2,
    geography: 'INDIA',
    region: null,
    sector: 'ALL',
    source: 'CEA_V20_0',
    sourceVersion: 'V20.0',
    sourceDocumentUrl: 'https://cea.nic.in/grid-emission-factors',
    effectiveFrom: '2024-04-01',
    effectiveTo: null,
    uncertaintyPct: 5.0,
    qualityRating: 'HIGH',
  },
  'Grid Electricity PAT (kWh)': {
    factorCode: 'ELEC_GRID_PAT_IN_CEA_2024',
    name: 'Grid Electricity PAT - CEA V20.0 (FY 2023-24)',
    category: 'ELECTRICITY',
    subCategory: 'GRID',
    factorValue: 0.000727,
    unitNumerator: 'tCO2',
    unitDenominator: 'kWh',
    ghgScope: 2,
    geography: 'INDIA',
    region: null,
    sector: 'POWER',
    source: 'CEA_V20_0',
    sourceVersion: 'V20.0',
    sourceDocumentUrl: 'https://cea.nic.in/grid-emission-factors',
    effectiveFrom: '2024-04-01',
    effectiveTo: null,
    uncertaintyPct: 5.0,
    qualityRating: 'HIGH',
  },
  'T&D Losses India (kWh)': {
    factorCode: 'ELEC_TD_LOSSES_IN_CEA_2024',
    name: 'India T&D Losses - CEA V20.0',
    category: 'ELECTRICITY',
    subCategory: 'TD_LOSSES',
    factorValue: 0.000073,
    unitNumerator: 'tCO2',
    unitDenominator: 'kWh',
    ghgScope: 3,
    geography: 'INDIA',
    region: null,
    sector: 'ALL',
    source: 'CEA_V20_0',
    sourceVersion: 'V20.0',
    sourceDocumentUrl: 'https://cea.nic.in/grid-emission-factors',
    effectiveFrom: '2024-04-01',
    effectiveTo: null,
    uncertaintyPct: 10.0,
    qualityRating: 'MEDIUM',
  },
  'Diesel (L)': {
    factorCode: 'FUEL_DIESEL_IPCC_2006',
    name: 'Diesel - IPCC 2006',
    category: 'FUEL_COMBUSTION',
    subCategory: 'DIESEL',
    factorValue: 2.68,
    unitNumerator: 'tCO2',
    unitDenominator: 'L',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 5.0,
    qualityRating: 'HIGH',
  },
  'Petrol (L)': {
    factorCode: 'FUEL_PETROL_IPCC_2006',
    name: 'Petrol/Gasoline - IPCC 2006',
    category: 'FUEL_COMBUSTION',
    subCategory: 'PETROL',
    factorValue: 2.31,
    unitNumerator: 'tCO2',
    unitDenominator: 'L',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 5.0,
    qualityRating: 'HIGH',
  },
  'Natural Gas (m3)': {
    factorCode: 'FUEL_NATURAL_GAS_IPCC_2006',
    name: 'Natural Gas - IPCC 2006',
    category: 'FUEL_COMBUSTION',
    subCategory: 'NATURAL_GAS',
    factorValue: 2.02,
    unitNumerator: 'tCO2',
    unitDenominator: 'm3',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 5.0,
    qualityRating: 'HIGH',
  },
  'Coal (kg)': {
    factorCode: 'FUEL_COAL_IPCC_2006',
    name: 'Coal - IPCC 2006',
    category: 'FUEL_COMBUSTION',
    subCategory: 'COAL',
    factorValue: 2.42,
    unitNumerator: 'tCO2',
    unitDenominator: 'kg',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 10.0,
    qualityRating: 'MEDIUM',
  },
  'LPG (kg)': {
    factorCode: 'FUEL_LPG_IPCC_2006',
    name: 'LPG - IPCC 2006',
    category: 'FUEL_COMBUSTION',
    subCategory: 'LPG',
    factorValue: 2.98,
    unitNumerator: 'tCO2',
    unitDenominator: 'kg',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 5.0,
    qualityRating: 'HIGH',
  },
  'Furnace Oil (L)': {
    factorCode: 'FUEL_FURNACE_OIL_IPCC_2006',
    name: 'Furnace Oil - IPCC 2006',
    category: 'FUEL_COMBUSTION',
    subCategory: 'FURNACE_OIL',
    factorValue: 3.18,
    unitNumerator: 'tCO2',
    unitDenominator: 'L',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 10.0,
    qualityRating: 'MEDIUM',
  },
  'Refrigerant R-410A (kg)': {
    factorCode: 'REFRIGERANT_R410A_IPCC_2006',
    name: 'Refrigerant R-410A - IPCC 2006',
    category: 'FUGITIVE',
    subCategory: 'REFRIGERANT_R410A',
    factorValue: 2088,
    unitNumerator: 'tCO2e',
    unitDenominator: 'kg',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 0.0,
    qualityRating: 'HIGH',
  },
  'Refrigerant R-22 (kg)': {
    factorCode: 'REFRIGERANT_R22_IPCC_2006',
    name: 'Refrigerant R-22 - IPCC 2006',
    category: 'FUGITIVE',
    subCategory: 'REFRIGERANT_R22',
    factorValue: 1810,
    unitNumerator: 'tCO2e',
    unitDenominator: 'kg',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 0.0,
    qualityRating: 'HIGH',
  },
  'Refrigerant R-32 (kg)': {
    factorCode: 'REFRIGERANT_R32_IPCC_2006',
    name: 'Refrigerant R-32 - IPCC 2006',
    category: 'FUGITIVE',
    subCategory: 'REFRIGERANT_R32',
    factorValue: 675,
    unitNumerator: 'tCO2e',
    unitDenominator: 'kg',
    ghgScope: 1,
    geography: 'GLOBAL',
    region: null,
    sector: 'ALL',
    source: 'IPCC_2006',
    sourceVersion: '2006',
    sourceDocumentUrl: 'https://www.ipcc-nggip.iges.or.jp/public/2006gl/',
    effectiveFrom: '2006-01-01',
    effectiveTo: null,
    uncertaintyPct: 0.0,
    qualityRating: 'HIGH',
  },
};

async function migrateFactors() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    console.log('🔍 Checking existing factors in database...');
    
    // Get existing factors
    const { rows: existingFactors } = await client.query(
      `SELECT factor_code, factor_value, source, source_version, effective_from, effective_to 
       FROM emission_factors WHERE is_active = TRUE`
    );
    
    console.log(`Found ${existingFactors.length} existing active factors`);
    
    let migrated = 0;
    let skipped = 0;
    let updated = 0;
    
    for (const [activityName, mapping] of Object.entries(EF_MAPPING)) {
      const serverValue = SERVER_EF[activityName];
      if (serverValue === undefined) {
        console.log(`⚠️  No SERVER_EF value for: ${activityName}`);
        continue;
      }
      
      // Check if factor already exists
      const existing = existingFactors.find(f => f.factor_code === mapping.factorCode);
      
      if (existing) {
        const dbValue = parseFloat(existing.factor_value);
        const serverVal = serverValue;
        
        // Compare values (with small tolerance for floating point)
        if (Math.abs(dbValue - serverVal) < 0.000001) {
          console.log(`✅ ${mapping.factorCode}: Already matches (${serverVal})`);
          skipped++;
          continue;
        }
        
        // Value differs - need to update or create version
        console.log(`🔄 ${mapping.factorCode}: DB has ${dbValue}, SERVER_EF has ${serverVal} - creating new version`);
        
        // Update base factor
        await client.query(
          `UPDATE emission_factors 
           SET factor_value = $1, source_version = $2, updated_at = NOW()
           WHERE factor_code = $3`,
          [serverVal, mapping.sourceVersion, mapping.factorCode]
        );
        
        // Create version record
        await client.query(
          `INSERT INTO emission_factor_versions (
            factor_id, factor_value, unit_numerator, unit_denominator,
            effective_from, effective_to, change_reason, changed_by
          ) VALUES (
            (SELECT factor_id FROM emission_factors WHERE factor_code = $1),
            $2, $3, $4, $5, $6, $7, $8
          )`,
          [
            mapping.factorCode,
            serverVal,
            mapping.unitNumerator,
            mapping.unitDenominator,
            '2024-04-01', // effective_from
            null, // effective_to
            `Updated from SERVER_EF migration (was ${existing.factor_value})`,
            '00000000-0000-0000-0000-000000000000' // system user
          ]
        );
        
        updated++;
} else {
        // Insert new factor
        console.log(`➕ ${mapping.factorCode}: Creating new factor (${serverValue})`);
        
        const columns = [
          'factor_code', 'name', 'description', 'category', 'sub_category',
          'factor_value', 'unit_numerator', 'unit_denominator', 'ghg_scope',
          'geography', 'region', 'sector', 'source', 'source_version',
          'source_document_url', 'effective_from', 'effective_to',
          'uncertainty_pct', 'quality_rating', 'is_active', 'is_custom',
          'created_by'
        ];
        
        const placeholders = columns.map((_, i) => `$${i+1}`).join(',');
        const sql = `INSERT INTO emission_factors (${columns.join(', ')}) VALUES (${Array.from({length: columns.length}, (_, i) => `$${i+1}`).join(',')}) RETURNING factor_id`;
        
        const params = [
          mapping.factorCode,
          mapping.name,
          `Migrated from SERVER_EF: ${activityName}`,
          mapping.category,
          mapping.subCategory,
          mapping.factorValue,
          mapping.unitNumerator,
          mapping.unitDenominator,
          mapping.ghgScope,
          mapping.geography,
          mapping.region,
          mapping.sector,
          mapping.source,
          mapping.sourceVersion,
          mapping.sourceDocumentUrl,
          mapping.effectiveFrom,
          mapping.effectiveTo,
          mapping.uncertaintyPct,
          mapping.qualityRating,
          true,
          false,
          'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
        ];
        
        const { rows } = await client.query(sql, params);
        
        const factorId = rows[0].factor_id;
        
        // Create initial version
        await client.query(
          `INSERT INTO emission_factor_versions (
            factor_id, factor_value, unit_numerator, unit_denominator,
            effective_from, effective_to, change_reason, changed_by
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
[
            factorId,
            mapping.factorValue,
            mapping.unitNumerator,
            mapping.unitDenominator,
            mapping.effectiveFrom,
            mapping.effectiveTo,
            'Initial version from SERVER_EF migration',
            'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
          ]
        );
        
        migrated++;
      }
    }
    
    await client.query('COMMIT');
    
    console.log('\n📊 Migration Summary:');
    console.log(`  ✅ Migrated (new): ${migrated}`);
    console.log(`  🔄 Updated (existing): ${updated}`);
    console.log(`  ⏭️  Skipped (already match): ${skipped}`);
    console.log(`  📦 Total processed: ${migrated + updated + skipped}`);
    
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

migrateFactors().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});