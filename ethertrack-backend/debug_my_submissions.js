const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

async function test() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Create a test user
    const { rows: userRows } = await client.query(
      `INSERT INTO users (email, password_hash, full_name, is_active, created_at, updated_at)
       VALUES ('test_ms@test.example.com', 'hash', 'Test User', true, NOW(), NOW())
       RETURNING id`
    );
    const userId = userRows[0].id;
    
    // Create a test project
    const { rows: projectRows } = await client.query(
      `INSERT INTO projects (developer_id, name, location, country, standard, project_type, developer_name, ipfs_document_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [userId, 'Test Project', 'Test Location, India', 'India', 'VCS', 'Renewable', 'Test Developer', 'QmTestHash']
    );
    const projectId = projectRows[0].id;
    
    // Create a test batch with developer_id
    const { rows: batchRows } = await client.query(
      `INSERT INTO carbon_batches 
         (developer_id, project_id, project_name, project_location, country,
          standard, project_type, developer,
          batch_number, serial_number_from, serial_number_to,
          quantity, total_credits, available_credits,
          vintage_year, expiry_date, registry_serial, doc_ipfs_hash,
          status, admin_status,
          credit_type, cbam_eligible, acva_name, acva_date, acva_status,
          icm_registry_id, banking_status, corresponding_adjustment, sdg_tags,
          icvcm_ccp_eligible, icvcm_ccp_label, icvcm_ccp_date,
          registry_link, methodology_id, additionality_type,
          permanence_rating, co_benefits_verified,
          custody_model)
       VALUES
         ($1,$2,$3,$4,$5,
          $6,$7,$8,
          $9,$10,$11,
          $12,$13,$14,
          $15,$16,$17,$18,
          'pending','pending',
          $19,$20,$21,$22,$23,
          $24,$25,$26,$27,
          $28,$29,$30,$31,$32,$33,
          'pooled')
       RETURNING id`,
      [
        userId, projectId, 'Test Project', 'Test Location, India', 'India',
        'VCS', 'Renewable', 'Test Developer',
        'BATCH-TEST-001', 'TEST-001', 'TEST-001',
        1000, 1000, 1000,
        2023, null, 'TEST-SERIAL', 'QmTestHash',
        'pending', 'pending',
        'voluntary', false,
        null, null, 'pending',
        null, 'available', 'none', JSON.stringify([7, 13]),
        false, null, null,
        null, null,
        'additionality_demonstrated', 'high', false,
        'pooled'
      ]
    );
    const batchId = batchRows[0].id;
    console.log('Created batch:', batchId);
    
    // Now test the my-submissions query
    const { rows } = await client.query(
      `SELECT cb.id, cb.project_name, cb.project_location, cb.country,
              cb.standard, cb.project_type, cb.developer, cb.quantity,
              cb.vintage_year, cb.expiry_date, cb.registry_serial,
              cb.doc_ipfs_hash, cb.admin_status, cb.admin_notes,
              cb.status, cb.created_at,
              cb.credit_type, cb.cbam_eligible,
              cb.acva_name, cb.acva_date, cb.acva_status,
              cb.icm_registry_id, cb.banking_status,
              cb.corresponding_adjustment, cb.sdg_tags,
              cb.icvcm_ccp_eligible, cb.icvcm_ccp_label, cb.icvcm_ccp_date,
              cb.registry_link, cb.methodology_id,
              cb.additionality_type, cb.permanence_rating, cb.co_benefits_verified,
              p.project_code AS project_id
       FROM carbon_batches cb
       LEFT JOIN projects p ON p.id = cb.project_id
       WHERE cb.developer_id = $1
         AND cb.admin_status IN ('pending', 'rejected')
       ORDER BY cb.created_at DESC
       LIMIT 200`,
      [userId]
    );
    
    console.log('Query result:', rows.length, 'rows');
    if (rows.length > 0) {
      console.log('First row:', JSON.stringify(rows[0], null, 2));
    }
    
    await client.query('ROLLBACK');
  } catch (e) {
    console.error('Test failed:', e.message, e.stack);
    await client.query('ROLLBACK');
  } finally {
    client.release();
    await pool.end();
  }
}

test();