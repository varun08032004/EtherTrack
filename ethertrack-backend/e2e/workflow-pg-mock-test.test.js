// E2E Test: PG Mock Test
const pg = require('pg');

describe('PG Mock Test', () => {
  test('PG Mock handles INSERT RETURNING', async () => {
    const pool = new pg.Pool();
    const client = await pool.connect();
    
    const result = await client.query(
      `INSERT INTO kyc_submissions
         (user_id, full_name, id_type, phone, kyc_data_hash,
           aadhaar_hash, pan_hash, doc_ipfs_hash, status, kyc_tier,
           kyc_type, entity_name, gstin, gstin_hash, business_pan, cin,
           signatory_designation, business_doc_ipfs_hash, consent_given, consent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending','phone',
               $9,$10,$11,$12,$13,$14,$15,$16,TRUE,NOW())
       RETURNING id, submitted_at`,
      [
        'user-id', 'Test User', 'pan', '+919876543210', '0xhash',
        null, '0xpanhash', 'QmTest123',
        'individual', null, null, null, null, null, null, null
      ]
    );
    
    console.log('Result:', result);
    console.log('Rows:', result.rows);
    console.log('Rows[0]:', result.rows[0]);
    
    expect(result.rows).toBeDefined();
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows[0].id).toBeDefined();
    
    await pg.Pool.end();
  });
});