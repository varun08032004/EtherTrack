const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    // Check user's emission activities
    const acts = await client.query(`SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE user_id = $1 GROUP BY scope`, ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('User emission activities by scope:', JSON.stringify(acts.rows, null, 2));
    
    // Check ghg_ledger entries
    const ledger = await client.query(`SELECT ghg_scope, SUM(co2e) as total_co2e, COUNT(*) as count FROM ghg_ledger WHERE posted_by = $1 GROUP BY ghg_scope`, ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('User GHG ledger by scope:', JSON.stringify(ledger.rows, null, 2));
  } finally { client.release(); await pool.end(); }
})();