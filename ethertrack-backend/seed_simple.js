const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000
});

async function seed() {
  console.log('Starting seed...');
  const client = await pool.connect();
  console.log('Connected');
  
  try {
    await client.query('BEGIN');
    console.log('Transaction started');
    
    const orgId = '00000000-0000-0000-0000-000000000001';
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    const year = 2024;
    
    console.log('Creating emission profile...');
    await client.query(`
      INSERT INTO emission_profiles 
      (user_id, company_name, company_cin, company_gstin, company_pan, company_type, industry, revenue_cr, employees, base_year, net_zero_year, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        company_name = EXCLUDED.company_name,
        company_cin = EXCLUDED.company_cin,
        company_gstin = EXCLUDED.company_gstin,
        company_pan = EXCLUDED.company_pan,
        company_type = EXCLUDED.company_type,
        industry = EXCLUDED.industry,
        revenue_cr = EXCLUDED.revenue_cr,
        employees = EXCLUDED.employees,
        base_year = EXCLUDED.base_year,
        net_zero_year = EXCLUDED.net_zero_year,
        updated_at = NOW()
    `, [
      'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
      'Test Corporation Ltd',
      'U12345MH2020PLC123456',
      '27AAACT1234A1Z5',
      'AAACT1234A',
      'Private Limited',
      'Manufacturing',
      150.5,
      500,
      2020,
      2050
    ]);
    console.log('Emission profile created');
    
    console.log('Creating BRSR Section A...');
    await client.query(`
      INSERT INTO brsr_section_a
      (org_id, year, entity, business, workforce, structure, grievance, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
      ON CONFLICT (org_id, year) DO UPDATE SET
        entity = EXCLUDED.entity,
        business = EXCLUDED.business,
        workforce = EXCLUDED.workforce,
        structure = EXCLUDED.structure,
        grievance = EXCLUDED.grievance,
        updated_at = NOW()
    `, [
      '00000000-0000-0000-0000-000000000001',
      2024,
      JSON.stringify({ cin: 'U12345MH2020PLC123456', name: 'Test Corporation Ltd' }),
      JSON.stringify({ activities: [] }),
      JSON.stringify({}),
      JSON.stringify({}),
      JSON.stringify({})
    ]);
    console.log('BRSR Section A created');
    
    console.log('Creating emission activities...');
    await client.query(`
      INSERT INTO emission_activities
      (user_id, date, activity, quantity, unit, scope, category, factor, co2e, source, notes, verified, logged_at, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
    `, ['c83408a5-926c-4c45-b9c8-48e1c35d3c20', '2024-01-15', 'Electricity India Location (kWh)', 100000, 'kWh', 2, 'Purchased Electricity Location-based', 0.000727, 72.7, 'Meter reading', 'January electricity bill', true, '2024-01-20']);
    console.log('Emission activity created');
    
    await client.query('COMMIT');
    console.log('Committed successfully!');
    
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();