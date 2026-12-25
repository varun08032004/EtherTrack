const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const year = 2024;

    const secA = await client.query('SELECT entity, business, workforce, structure, grievance FROM brsr_section_a WHERE org_id = $1 AND year = $2', [orgId, year]);
    
    console.log('secA.rows[0] keys:', Object.keys(secA.rows[0]));
    console.log('business type:', typeof secA.rows[0].business);
    console.log('business:', secA.rows[0].business);
    console.log('business.activities:', secA.rows[0].business?.activities);
    console.log('business.products:', secA.rows[0].business?.products);
    console.log('workforce:', secA.rows[0].workforce);
    console.log('structure:', secA.rows[0].structure);
    console.log('grievance:', secA.rows[0].grievance);
    
    // Now test the adapter function
    const sA = secA.rows[0];
    const b = sA.business || {};
    console.log('\nb =', b);
    console.log('b.activities =', b.activities);
    console.log('b.products =', b.products);
    console.log('b.nationalPlants =', b.nationalPlants);
    
    const w = sA.workforce || {};
    console.log('\nw =', w);
    console.log('w.empPermMale =', w.empPermMale);
    console.log('w.workerPermMale =', w.workerPermMale);
    console.log('w.womenBodTotal =', w.womenBodTotal);
    console.log('w.womenBodNo =', w.womenBodNo);
    console.log('w.womenKmpTotal =', w.womenKmpTotal);
    console.log('w.womenKmpNo =', w.womenKmpNo);
    
    const s = sA.structure || {};
    console.log('\ns =', s);
    console.log('s.entities =', s.entities);
    console.log('s.csrApplicable =', s.csrApplicable);
    console.log('s.turnoverRs =', s.turnoverRs);
    console.log('s.netWorthRs =', s.netWorthRs);
    
    const g = sA.grievance || {};
    console.log('\ng =', g);
    console.log('g.rows =', g.rows);
    
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);