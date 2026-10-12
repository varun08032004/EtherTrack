import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  // Find the correct factor_version_id for each factor used in backfilled ledger entries
  const ledgerEntries = await safeQuery(`
    SELECT DISTINCT gl.factor_id
    FROM ghg_ledger gl
    WHERE gl.posted_by = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
    AND gl.factor_version_id = gl.factor_id
  `);
  
  console.log('Factors needing version fix:', ledgerEntries.rows.map(r => r.factor_id));
  
  // Get the latest factor_version for each factor
  for (const row of ledgerEntries.rows) {
    const factorId = row.factor_id;
    const version = await safeQuery(`
      SELECT version_id FROM emission_factor_versions 
      WHERE factor_id = $1 
      ORDER BY created_at DESC 
      LIMIT 1
    `, [factorId]);
    
    if (version.rows.length > 0) {
      const versionId = version.rows[0].version_id;
      console.log(`Updating factor ${factorId} to version ${versionId}`);
      
      await safeQuery(`
        UPDATE ghg_ledger 
        SET factor_version_id = $1
        WHERE factor_id = $2 AND factor_version_id = factor_id
        AND posted_by = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
      `, [versionId, factorId]);
    } else {
      console.log(`No version found for factor ${factorId}`);
    }
  }
  
  // Verify
  const verify = await safeQuery(`
    SELECT gl.calculation_id, gl.factor_id, gl.factor_version_id, gl.classification,
           ec.factor_version_id as ec_factor_version_id
    FROM ghg_ledger gl
    LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.posted_by = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
    AND gl.classification != 'AUTHORITATIVE'
    LIMIT 10
  `);
  console.log('After fix:', JSON.stringify(verify.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);