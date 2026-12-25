const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

async function test() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // First, create a test user
    const { rows: userRows } = await client.query(
      `INSERT INTO users (email, password_hash, full_name, is_active, created_at, updated_at)
       VALUES ('test2@example.com', 'hash', 'Test User', true, NOW(), NOW())
       RETURNING id`
    );
    const userId = userRows[0].id;
    
    // Create a test batch
    // Create a test project first
    const { rows: projectRows } = await client.query(
      `INSERT INTO projects (developer_id, name, location, country, standard, project_type, developer_name, ipfs_document_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [userId, 'Test Project', 'Test Location, India', 'India', 'VCS', 'Renewable', 'Test Developer', 'QmTestHash']
    );
    const projectId = projectRows[0].id;
    
    // Create a test batch
    const { rows: batchRows } = await client.query(
      `INSERT INTO carbon_batches 
         (developer_id, project_id, project_name, project_location, country,
          standard, project_type, developer,
          batch_number, serial_number_from, serial_number_to,
          quantity, total_credits, available_credits,
          vintage_year, expiry_date, registry_serial, doc_ipfs_hash,
          status, admin_status,
          token_id, tokenised_at, custody_model)
       VALUES
         ($1, $2, $3, $4, $5,
          $6, $7, $8,
          $9, $10, $11,
          $12, $13, $14,
          $15, $16, $17, $18,
          'approved', 'approved',
          $19, NOW(), 'pooled')
       RETURNING id, available_credits`,
      [
        userId, projectId, 'Test Project', 
        'Test Location, India', 'India',
        'VCS', 'Renewable', 'Test Developer',
        'BATCH-TEST-001', 'TEST-001', 'TEST-001',
        1000, 1000, 1000,
        2023, null, 'TEST-SERIAL',
        'QmTestHash',
        12345
      ]
    );
    const batchId = batchRows[0].id;
    console.log('Created batch:', batchId, 'available_credits:', batchRows[0].available_credits);
    
    // Now try the UPDATE query from confirm-listing
    const listingId = 12345;
    const pricePerCreditInr = 1500;
    const listedQty = 500;
    
    try {
      await client.query(
        `UPDATE carbon_batches
         SET listing_id_onchain   = $1,
             price_per_credit_inr = COALESCE($2, price_per_credit_inr),
             listed_quantity      = $3,
             updated_at           = NOW()
         WHERE id = $4 AND developer_id = $5`,
        [listingId, pricePerCreditInr || null, listedQty, batchId, userId]
      );
      console.log('UPDATE succeeded');
      
      // Check the result
      const { rows } = await client.query(`SELECT listing_id_onchain, price_per_credit_inr, listed_quantity FROM carbon_batches WHERE id = $1`, [batchId]);
      console.log('After UPDATE:', rows[0]);
    } catch (e) {
      console.error('UPDATE failed:', e.message, e.code, e.detail, e.constraint);
    }
    
    await client.query('ROLLBACK');
  } catch (e) {
    console.error('Test failed:', e.message);
    await client.query('ROLLBACK');
  } finally {
    client.release();
    await pool.end();
  }
}

test();