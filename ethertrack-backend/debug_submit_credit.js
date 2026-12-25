const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

async function test() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Create a test user
    const { rows: userRows } = await client.query(
      `INSERT INTO users (email, password_hash, full_name, is_active, created_at, updated_at)
       VALUES ('test3@example.com', 'hash', 'Test User', true, NOW(), NOW())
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
    
    // Try the INSERT query from submit-credit
    const batchNumber = `BATCH-${Date.now()}-${require('crypto').randomBytes(4).toString('hex').toUpperCase()}`;
    const registrySerial = `TEST-${Date.now()}-${require('crypto').randomBytes(4).toString('hex').toUpperCase()}`;
    
    try {
      const { rows } = await client.query(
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
            permanence_rating, co_benefits_verified, submitted_from_org_id,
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
           $28,$29,$30,
           $31,$32,$33,$34,
           'pooled')
        RETURNING id`,
        [
          userId, projectId, 'Test Project', 'Test Location, India', 'India',
          'VCS', 'Renewable', 'Test Developer',
          batchNumber, registrySerial, registrySerial,
          1000, 1000, 1000,
          2023, null, registrySerial, 'QmTestHash',
          'voluntary', false,
          null, null, 'pending',
          null, 'available', 'none', JSON.stringify([7, 13]),
          false, null, null,
          null, null,
          'additionality_demonstrated', 'high', false,
          null,
        ]
      );
      console.log('INSERT succeeded:', rows[0]);
    } catch (e) {
      console.error('INSERT failed:', e.message, e.code, e.detail, e.constraint, e.column);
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