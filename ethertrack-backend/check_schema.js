const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    // Check unit_conversions table
    console.log('=== unit_conversions columns ===');
    const ucCols = await client.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'unit_conversions' 
      ORDER BY ordinal_position
    `);
    console.log(ucCols.rows.map(r => r.column_name).join(', '));
    
    // Check facilities table
    console.log('\n=== facilities columns ===');
    const facCols = await client.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'facilities' 
      ORDER BY ordinal_position
    `);
    console.log(facCols.rows.map(r => r.column_name).join(', '));
    
    // Check unit_conversions data
    console.log('\n=== unit_conversions sample data ===');
    const ucData = await client.query('SELECT * FROM unit_conversions LIMIT 5');
    console.log(ucData.rows);
    
    // Check organizations table
    console.log('\n=== organizations sample ===');
    const orgData = await client.query('SELECT org_id, name, consolidation_approach_id FROM organizations LIMIT 3');
    console.log(orgData.rows);
    
    // Check business_units
    console.log('\n=== business_units sample ===');
    const buData = await client.query('SELECT bu_id, name, org_id, control_type, ownership_type FROM business_units LIMIT 3');
    console.log(buData.rows);
    
    // Check facilities
    console.log('\n=== facilities sample ===');
    const facData = await client.query('SELECT facility_id, name, bu_id, org_id FROM facilities LIMIT 3');
    console.log(facData.rows);
    
    // Check BRSR framework versions
    console.log('\n=== BRSR framework versions ===');
    const brsrVers = await client.query('SELECT version_code, name, effective_from, effective_to FROM brsr_framework_versions');
    console.log(brsrVers.rows);
    
    // Check BRSR metrics
    console.log('\n=== BRSR metrics sample ===');
    const brsrMetrics = await client.query('SELECT metric_id, question_number, principle_id, indicator_type, canonical_activity_types FROM brsr_metrics LIMIT 5');
    console.log(brsrMetrics.rows);
    
    // Check value_chain_partners
    console.log('\n=== value_chain_partners ===');
    const vcp = await client.query('SELECT * FROM value_chain_partners LIMIT 3');
    console.log(vcp.rows);
    
    // Check materiality_thresholds
    console.log('\n=== materiality_thresholds ===');
    const mt = await client.query('SELECT * FROM materiality_thresholds LIMIT 3');
    console.log(mt.rows);
    
    // Check consolidation_approaches
    console.log('\n=== consolidation_approaches ===');
    const ca = await client.query('SELECT * FROM consolidation_approaches');
    console.log(ca.rows);
    
  } catch (e) {
    console.error('Error:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}
check();