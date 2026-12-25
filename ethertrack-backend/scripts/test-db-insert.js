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

const TEST_PREFIX = 'e2e_test_';

async function test() {
  const testId = `${TEST_PREFIX}${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const email = `${testId}@test.example.com`;
  const password = 'TestPassword123!';
  const fullName = `Test User ${testId}`;
  
  const passwordHash = await bcrypt.hash(password, 12);
  const otp = '123456';
  const otpHash = await bcrypt.hash(otp, 8);
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const { rows } = await client.query(
      `INSERT INTO users
         (email, password_hash, full_name, company_name, designation, is_company_account,
          email_otp, email_otp_expires, otp_attempts, role, email_verified, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,TRUE,TRUE)
       RETURNING id, email, full_name, role`,
      [email, passwordHash, fullName, null, null, false,
       '123456', otpExpires, 'user']
    );
    
    const user = rows[0];
    console.log('User created:', user);
    
    // Now create KYC submission
    const kycDataHash = crypto.createHash('sha256').update(`pan:TEST12345:+919876543210:Test User`).digest('hex');
    const idHash = crypto.createHash('sha256').update('pan:TEST12345').digest('hex');
    const canonicalPanHash = `0x${idHash}`;
    
    const { rows: kycRows } = await client.query(
      `INSERT INTO kyc_submissions
         (user_id, full_name, id_type, phone, kyc_data_hash,
          aadhaar_hash, pan_hash, doc_ipfs_hash, status, kyc_tier,
          kyc_type, entity_name, gstin, gstin_hash, business_pan, cin,
          signatory_designation, business_doc_ipfs_hash, consent_given, consent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending','phone',
               $9,$10,$11,$12,$13,$14,$15,$16,TRUE,NOW())
       RETURNING id, submitted_at`,
      [
        user.id, 'Test User', 'pan', '+919876543210', `0x${kycDataHash}`,
        null, canonicalPanHash, 'QmTest123',
        'individual', null, null, null, null, null, null, null
      ]
    );
    
    console.log('KYC submission created:', kycRows[0]);
    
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