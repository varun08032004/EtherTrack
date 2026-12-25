const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
require('dotenv').config({ path: '.env' });

const TEST_DB_URL = process.env.DATABASE_URL;
const isLocal = process.env.NODE_ENV === 'development' || 
                TEST_DB_URL?.includes('localhost') || 
                TEST_DB_URL?.includes('127.0.0.1');

const pool = new Pool({
  connectionString: TEST_DB_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  max: 5,
});

async function test() {
  const testId = `test_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const email = `${testId}@test.example.com`;
  const password = 'TestPassword123!';
  const fullName = `Test User ${testId}`;
  
  const passwordHash = await bcrypt.hash('TestPassword123!', 12);
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Create user
    const { rows } = await client.query(
      `INSERT INTO users
         (email, password_hash, full_name, email_verified, is_active)
       VALUES ($1,$2,$3,TRUE,TRUE)
       RETURNING id, email`,
      [email, await bcrypt.hash('TestPassword123!', 12), 'Test User']
    );
    
    const user = rows[0];
    console.log('User created:', user.id);
    
    // Create first KYC submission
    const kycDataHash = crypto.createHash('sha256').update('pan:TEST12345:+919876543210:Test User').digest('hex');
    const idHash = crypto.createHash('sha256').update('pan:TEST12345').digest('hex');
    const canonicalPanHash = `0x${idHash}`;
    
    console.log('Creating first KYC submission...');
    const { rows: kycRows1 } = await client.query(
      `INSERT INTO kyc_submissions
         (user_id, full_name, id_type, phone, kyc_data_hash,
          aadhaar_hash, pan_hash, doc_ipfs_hash, status, kyc_tier,
          kyc_type, entity_name, gstin, gstin_hash, business_pan, cin,
          signatory_designation, business_doc_ipfs_hash, consent_given, consent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending','phone',
               $9,$10,$11,$12,$13,$14,$15,$16,TRUE,NOW())
       RETURNING id, submitted_at`,
      [
        user.id, 'Test User', 'pan', '+919876543210', `0xtest1`,
        null, '0xtestpan', 'QmTest123',
        'individual', null, null, null, null, null, null, null
      ]
    );
    
    console.log('First KYC submission created:', kycRows1[0].id);
    
    // Try to create second KYC submission for same user
    console.log('Creating second KYC submission...');
    try {
      const { rows: kycRows2 } = await client.query(
        `INSERT INTO kyc_submissions
           (user_id, full_name, id_type, phone, kyc_data_hash,
            aadhaar_hash, pan_hash, doc_ipfs_hash, status, kyc_tier,
            kyc_type, entity_name, gstin, gstin_hash, business_pan, cin,
            signatory_designation, business_doc_ipfs_hash, consent_given, consent_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending','phone',
                 $9,$10,$11,$12,$13,$14,$15,$16,TRUE,NOW())
         RETURNING id, submitted_at`,
        [
          user.id, 'Test User 2', 'pan', '+919876543211', `0xtest2`,
          null, '0xtestpan2', 'QmTest124',
          'individual', null, null, null, null, null, null, null
        ]
      );
      console.log('Second KYC submission created:', kycRows2[0].id);
    } catch (e) {
      console.log('Second insert failed (expected if unique constraint):', e.message);
    }
    
    await client.query('COMMIT');
    console.log('SUCCESS!');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('ERROR:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

test();