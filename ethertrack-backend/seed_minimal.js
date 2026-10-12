const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000
});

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
      '{}', '{}', '{}',
      year
    ]);
    console.log('BRSR Environmental created');
    
    // BRSR Principles
    const principles = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9'];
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

async function main() {
  const { Pool } = require('pg');
  require('dotenv').config();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });
  try {
    await seed();
  } catch (e) {
    console.error('Fatal error:', e.message);
  }
}

seed().catch(console.error);