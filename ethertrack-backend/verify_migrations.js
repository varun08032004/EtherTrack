const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function verify() {
  const client = await pool.connect();
  try {
    // Check migration 081 - conversion function
    console.log('=== Checking get_conversion_at_date function ===');
    const funcResult = await client.query(`
      SELECT proname, proargnames, prosrc 
      FROM pg_proc 
      WHERE proname = 'get_conversion_at_date'
    `);
    console.log('Function exists:', funcResult.rows.length > 0);
    if (funcResult.rows.length > 0) {
      console.log('Args:', funcResult.rows[0].proargnames);
    }

    // Check immutability trigger on emission_calculations
    console.log('\n=== Checking immutability trigger on emission_calculations ===');
    const triggerResult = await client.query(`
      SELECT tgname, tgenabled 
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relname = 'emission_calculations' 
      AND tgname LIKE '%mutation%'
    `);
    console.log('Trigger exists:', triggerResult.rows.length > 0);
    if (triggerResult.rows.length > 0) {
      console.log('Trigger name:', triggerResult.rows[0].tgname);
      console.log('Enabled:', triggerResult.rows[0].tgenabled);
    }

    // Check migration 082 tables
    console.log('\n=== Checking migration 082 tables ===');
    const tables = ['brsr_framework_versions', 'brsr_metrics', 'brsr_metric_values', 'value_chain_partners', 'materiality_thresholds', 'partner_materiality_assessments'];
    for (const table of tables) {
      const res = await client.query(`SELECT COUNT(*) FROM information_schema.tables WHERE table_name = $1`, [table]);
      console.log(table, 'exists:', res.rows[0].count > 0);
    }

    // Check reconciliation service tables
    console.log('\n=== Checking ghg_ledger table for reconciliation ===');
    const ledgerCols = await client.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'ghg_ledger' 
      ORDER BY ordinal_position
    `);
    console.log('ghg_ledger columns:', ledgerCols.rows.map(r => r.column_name).join(', '));

    // Check consolidation boundary tables
    console.log('\n=== Checking org hierarchy tables ===');
    const orgTables = ['organizations', 'business_units', 'consolidation_approaches', 'organization_hierarchy', 'business_unit_hierarchy'];
    for (const table of orgTables) {
      const res = await client.query(`SELECT COUNT(*) FROM information_schema.tables WHERE table_name = $1`, [table]);
      console.log(table, 'exists:', res.rows[0].count > 0);
    }

    // Test get_conversion_at_date
    console.log('\n=== Testing get_conversion_at_date ===');
    try {
      const convResult = await client.query(`
        SELECT * FROM get_conversion_at_date('kWh', 'MWh', '2024-01-15', NULL, NULL)
      `);
      console.log('kWh to MWh conversion:', convResult.rows);
    } catch (e) {
      console.log('Error:', e.message);
    }

    // Check facilities table for DG context hints
    console.log('\n=== Checking facilities for DG context ===');
    const facResult = await client.query(`
      SELECT facility_id, name, metadata 
      FROM facilities 
      WHERE metadata IS NOT NULL
      LIMIT 5
    `);
    console.log('Facilities with metadata:', facResult.rows.length);
    if (facResult.rows.length > 0) {
      console.log('Sample metadata:', JSON.stringify(facResult.rows[0].metadata).substring(0, 200));
    }

    // Check BRSR framework versions
    console.log('\n=== Checking BRSR framework versions ===');
    const brsrVers = await client.query(`SELECT version_code, name, effective_from, effective_to FROM brsr_framework_versions`);
    console.log('BRSR versions:', brsrVers.rows);

    // Check consolidation approaches
    console.log('\n=== Checking consolidation approaches ===');
    const consApproaches = await client.query(`SELECT code, name FROM consolidation_approaches`);
    console.log('Consolidation approaches:', consApproaches.rows);

    // Check organizations hierarchy
    console.log('\n=== Checking organizations ===');
    const orgs = await client.query(`SELECT org_id, name, consolidation_approach_id FROM organizations LIMIT 5`);
    console.log('Organizations:', orgs.rows);

    // Check business units
    console.log('\n=== Checking business units ===');
    const bus = await client.query(`SELECT bu_id, name, org_id, control_type, ownership_type FROM business_units LIMIT 5`);
    console.log('Business units:', bus.rows);

    // Check facilities with control_type
    console.log('\n=== Checking facilities with control info ===');
    const facs = await client.query(`SELECT facility_id, name, control_type, ownership_type FROM facilities LIMIT 5`);
    console.log('Facilities:', facs.rows);

  } catch (e) {
    console.error('Error:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}
verify();