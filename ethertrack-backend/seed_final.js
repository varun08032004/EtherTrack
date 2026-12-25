const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000
});

const principles = ['p1', 'p2', 'p3', 'p4', 'p5', 'p7', 'p8', 'p9'];

async function seed() {
  console.log('Starting comprehensive seed...');
  const client = await pool.connect();
  console.log('Connected');
  
  try {
    await client.query('BEGIN');
    console.log('Transaction started');
    
    const orgId = '00000000-0000-0000-0000-000000000001';
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    const year = 2024;
    
    console.log('Creating BRSR Section B...');
    await client.query(`
      INSERT INTO brsr_section_b
      (org_id, year, policy_matrix, non_coverage, governance, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT (org_id, year) DO UPDATE SET
        policy_matrix = EXCLUDED.policy_matrix,
        non_coverage = EXCLUDED.non_coverage,
        governance = EXCLUDED.governance,
        updated_at = NOW()
    `, [
      orgId,
      year,
      '{}', '{}', '{}'
    ]);
    console.log('BRSR Section B created');
    
    // BRSR Environmental (user-scoped)
    console.log('Creating BRSR Environmental...');
    await client.query(`
      INSERT INTO brsr_environmental
      (user_id, year, energy, water, waste, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT (user_id, year) DO UPDATE SET
        energy = EXCLUDED.energy,
        water = EXCLUDED.water,
        waste = EXCLUDED.waste,
        updated_at = NOW()
    `, [
      'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
      year,
      '{}', '{}', '{}'
    ]);
    console.log('BRSR Environmental created');
    
    // BRSR Principles
    for (const pid of principles) {
      await client.query(`
        INSERT INTO brsr_principles (org_id, year, principle_id, data, created_at, updated_at)
        VALUES ($1, $2, $3, $4, NOW(), NOW())
        ON CONFLICT (org_id, year, principle_id) DO UPDATE SET
          data = EXCLUDED.data,
          updated_at = NOW()
      `, ['00000000-0000-0000-0000-000000000001', 2024, pid, '{}']);
    }
    console.log('BRSR Principles created');
    
    // 4. Create emission activities for the user (individual scope)
    const activities = [
      { date: '2024-01-15', activity: 'Electricity India Location (kWh)', quantity: 100, unit: 'kWh', scope: 2, category: 'Purchased Electricity Location-based', factor: 0.000727, co2e: 0.0727, source: 'Meter reading', notes: 'January electricity bill', verified: true, logged_at: '2024-01-20' },
      { date: '2024-02-15', activity: 'Electricity India Location (kWh)', quantity: 95, unit: 'kWh', scope: 2, category: 'Purchased Electricity Location-based', factor: 0.000727, co2e: 0.069065, source: 'Meter reading', notes: 'February electricity bill', verified: true, logged_at: '2024-02-20' },
      { date: '2024-03-15', activity: 'Electricity India Location (kWh)', quantity: 110, unit: 'kWh', scope: 2, category: 'Purchased Electricity Location-based', factor: 0.000727, co2e: 0.07997, source: 'Meter reading', notes: 'March electricity bill', verified: true, logged_at: '2024-03-20' },
      { date: '2024-01-20', activity: 'Diesel (L)', quantity: 5000, unit: 'L', scope: 1, category: 'Stationary Combustion', factor: 2.68, co2e: 13.4, source: 'Fuel invoice', notes: 'DG set fuel', verified: true, logged_at: '2024-01-25' },
      { date: '2024-02-20', activity: 'Diesel (L)', quantity: 3000, unit: 'L', scope: 1, category: 'Stationary Combustion', factor: 2.68, co2e: 8.04, source: 'Fuel invoice', notes: 'DG set fuel', verified: true, logged_at: '2024-02-25' },
      { date: '2024-03-20', activity: 'Diesel (L)', quantity: 4000, unit: 'L', scope: 1, category: 'Stationary Combustion', factor: 2.68, co2e: 10.72, source: 'Fuel invoice', notes: 'DG set fuel', verified: true, logged_at: '2024-03-25' },
      { date: '2024-01-10', activity: 'Natural Gas (m3)', quantity: 50000, unit: 'm3', scope: 1, category: 'Stationary Combustion', factor: 2.02, co2e: 101, source: 'Gas meter', notes: 'Boiler fuel', verified: true, logged_at: '2024-01-15' },
      { date: '2024-02-10', activity: 'Natural Gas (m3)', quantity: 45000, unit: 'm3', scope: 1, category: 'Stationary Combustion', factor: 2.02, co2e: 90.9, source: 'Gas meter', notes: 'Boiler fuel', verified: true, logged_at: '2024-02-15' },
      { date: '2024-03-10', activity: 'Natural Gas (m3)', quantity: 55000, unit: 'm3', scope: 1, category: 'Stationary Combustion', factor: 2.02, co2e: 111.1, source: 'Gas meter', notes: 'Boiler fuel', verified: true, logged_at: '2024-03-15' },
      { date: '2024-01-25', activity: 'Refrigerant R-410A (kg)', quantity: 50, unit: 'kg', scope: 1, category: 'Fugitive Emissions', factor: 2088, co2e: 104.4, source: 'Service record', notes: 'AC refill', verified: true, logged_at: '2024-01-30' },
      { date: '2024-02-01', activity: 'Company Vehicle Diesel (km)', quantity: 5000, unit: 'km', scope: 1, category: 'Mobile Combustion', factor: 0.24, co2e: 1.2, source: 'Logbook', notes: 'Company vehicle', verified: true, logged_at: '2024-02-05' },
      { date: '2024-03-01', activity: 'Air Travel Short (km)', quantity: 10000, unit: 'km', scope: 3, category: 'Cat 6: Business Travel', factor: 0.255, co2e: 2.55, source: 'Ticket', notes: 'Business trip Mumbai-Delhi', verified: true, logged_at: '2024-03-05' },
      { date: '2024-02-15', activity: 'Road Freight (tonne-km)', quantity: 100000, unit: 't-km', scope: 3, category: 'Cat 4: Upstream Transport & Distribution', factor: 0.062, co2e: 6.2, source: 'Freight invoice', notes: 'Raw material transport', verified: true, logged_at: '2024-02-20' },
      { date: '2024-03-15', activity: 'Air Travel Long (km)', quantity: 5000, unit: 'km', scope: 3, category: 'Cat 6: Business Travel', factor: 0.195, co2e: 0.975, source: 'Ticket', notes: 'International conference', verified: true, logged_at: '2024-03-20' },
    ];
    
    for (const act of activities) {
      await client.query(`
        INSERT INTO emission_activities
        (user_id, date, activity, quantity, unit, scope, category, factor, co2e, source, notes, verified, logged_at, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      `, [userId, act.date, act.activity, act.quantity, act.unit, act.scope, act.category, act.factor, act.co2e, act.source, act.notes, act.verified, act.logged_at]);
    }
    console.log('Emission activities created:', activities.length);
    
    // 5. Create retirements for the user
    const retirements = [
      { retired_by: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20', amount: 100, token_id: 1234, wallet_address: '0x1234', project_name: 'Renewable Energy India', standard: 'VCS', retire_year: 2024, retired_at: '2024-03-15', serial_number: 'VCS-1234-100' },
      { retired_by: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20', amount: 50, token_id: 5678, wallet_address: '0x5678', project_name: 'Forest Conservation Brazil', standard: 'GS', retire_year: 2024, retired_at: '2024-06-15', serial_number: 'GS-5678-50' }
    ];
    
    for (const ret of retirements) {
      await client.query(`
        INSERT INTO retirements
        (retired_by, amount, token_id, wallet_address, project_name, standard, retire_year, retired_at, serial_number, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      `, [ret.retired_by, ret.amount, ret.token_id, ret.wallet_address, ret.project_name, ret.standard, ret.retire_year, ret.retired_at, ret.serial_number]);
    }
    console.log('Retirements created:', retirements.length);
    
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