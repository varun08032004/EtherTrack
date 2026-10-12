import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function verify() {
  try {
    // Check specific data
    const factors = await pool.query("SELECT factor_code, category FROM emission_factors WHERE factor_code LIKE 'TRANSPORT%' OR factor_code LIKE 'TRAVEL%'");
    console.log('\nTransport/Travel factors:');
    console.table(factors.rows);
    
    const facilities = await pool.query("SELECT facility_id, name, code FROM facilities WHERE facility_id IN ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000005')");
    console.log('\nTest facilities:');
    console.table(facilities.rows);
    
    const categories = await pool.query("SELECT category_code, name FROM activity_categories WHERE category_code IN ('TRANSPORT', 'BUSINESS_TRAVEL')");
    console.log('\nCategories:');
    console.table(categories.rows);
    
    // Check ai_model_invocations for recent activity
    const invocations = await pool.query("SELECT id, provider, model, routing_decision, created_at FROM ai_model_invocations ORDER BY created_at DESC LIMIT 5");
    console.log('\nRecent AI invocations:');
    console.table(invocations.rows);
    
  } catch(e) { console.error(e); }
  await pool.end();
}

verify();