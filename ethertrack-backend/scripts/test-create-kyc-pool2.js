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

function generateTestId() {
  return `${TEST_PREFIX}${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

async function createTestUser(overrides = {}) {
  const testId = generateTestId();
  const email = overrides.email || `${testId}@test.example.com`;
  const password = overrides.password || 'TestPassword123!';
  const fullName = overrides.fullName || `Test User ${testId}`;
  const role = overrides.role || 'user';
  const accountType = overrides.accountType || 'individual';
  const companyName = overrides.companyName || null;
  const designation = overrides.designation || null;
  const isCompanyAccount = accountType === 'business';
  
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
      [email, await bcrypt.hash(password, 12), fullName, companyName, designation, isCompanyAccount,
       '123456', new Date(Date.now() + 10 * 60 * 1000), role]
    );
    
    const user = rows[0];
    
    await client.query('COMMIT');
    
    return { ...user, password, otp: '123456' };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function createKYCSubmission(userId, overrides = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const kycType = overrides.kycType || 'individual';
    const idType = overrides.idType || 'pan';
    const idNumber = overrides.idNumber || `TEST${Date.now().toString().slice(-10)}`;
    const fullName = overrides.fullName || 'Test User';
    const phone = overrides.phone || '+919876543210';
    const docIpfsHash = overrides.docIpfsHash || `Qm${crypto.randomBytes(32).toString('hex')}`;
    
    const normalized = idType === 'pan' ? idNumber.toUpperCase() : idNumber.replace(/\s/g, '');
    const kycDataHash = crypto.createHash('sha256').update(`${idType}:${normalized}:${phone}:${fullName}`).digest('hex');
    const idHash = crypto.createHash('sha256').update(`${idType}:${normalized}`).digest('hex');
    
    let canonicalAadhaarHash = null;
    let canonicalPanHash = null;
    if (idType === 'aadhaar') canonicalAadhaarHash = `0x${idHash}`;
    if (idType === 'pan') canonicalPanHash = `0x${idHash}`;
    
    console.log('About to insert KYC submission for user:', userId);
    console.log('Pool constructor:', pool.constructor.name);
    console.log('Client constructor:', client.constructor.name);
    console.log('pg module:', require('pg'));
    console.log('pg.Pool:', require('pg').Pool);
    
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
        userId, fullName, 'pan', '+919876543210', `0x${crypto.createHash('sha256').update('pan:TEST12345:+919876543210:Test User').digest('hex')}`,
        null, `0x${crypto.createHash('sha256').update('pan:TEST12345').digest('hex')}`, 'QmTest123',
        'individual', null, null, null, null, null, null, null
      ]
    );
    
    console.log('KYC submission result:', result);
    console.log('KYC submission rows:', result.rows);
    console.log('KYC submission rows[0]:', result.rows[0]);
    
    await pool.query(
      `UPDATE users SET kyc_status='submitted', full_name=$1, kyc_submission_id=$2, kyc_submitted_at=NOW(), kyc_type=$3 WHERE id=$4`,
      ['Test User', result.rows[0].id, 'individual', userId]
    );
    
    await pool.query('COMMIT');
    return result.rows[0];
  } catch (e) {
    await pool.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function test() {
  const user = await createTestUser({});
  console.log('User created:', user);
  
  const submission = await createKYCSubmission(user.id, { idType: 'pan' });
  console.log('KYC submission created:', submission);
  
  await pool.end();
}

test().catch(e => {
  console.error('ERROR:', e.message);
  console.error(e.stack);
  pool.end();
});