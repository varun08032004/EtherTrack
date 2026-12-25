// E2E Test Setup - Isolated test environment for EtherTrack
// Creates synthetic test users and manages test data isolation

const { safeQuery, withTransaction, pool } = require('./db/pool');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const request = require('supertest');
require('dotenv').config({ path: '.env' });

const TEST_PREFIX = 'e2e_test_';

// Generate unique test identifiers
function generateTestId() {
  return `${TEST_PREFIX}${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

// Test user factory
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
          email_otp, email_otp_expires, otp_attempts, role, email_verified, is_active,
          subscription_plan, subscription_cycle)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,TRUE,TRUE,$10,$11)
       RETURNING id, email, full_name, role`,
      [email, passwordHash, fullName, companyName, designation, isCompanyAccount,
       otpHash, otpExpires, role, overrides.subscriptionPlan || 'free', overrides.subscriptionCycle || 'monthly']
    );
    
    const user = rows[0];
    
    // Create organisation for business accounts
    if (isCompanyAccount && companyName) {
      const slug = `${companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 46)}-${crypto.randomBytes(3).toString('hex')}`;
      const { rows: orgRows } = await client.query(
        `INSERT INTO organisations
           (name, slug, company_type, industry, owner_id,
            subscription_plan, subscription_status, seats_limit)
         VALUES ($1,$2,$3,$4,$5,'starter','trial',3)
         RETURNING id`,
        [companyName, slug, overrides.companyType || 'private', overrides.industrySector || 'Technology', user.id]
      );
      
      await client.query(
        `INSERT INTO org_members (org_id, user_id, team_role, status, accepted_at)
         VALUES ($1,$2,'owner','active',NOW())`,
        [orgRows[0].id, user.id]
      );
      
      await client.query(
        `UPDATE users SET org_id=$1, team_role='owner' WHERE id=$2`,
        [orgRows[0].id, user.id]
      );
    }
    
    await client.query('COMMIT');
    
    return { ...user, password, otp, testId };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Create test user with KYC pending
async function createTestUserWithKYC(overrides = {}) {
  const testId = `e2e_kyc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const email = overrides.email || `${testId}@test.example.com`;
  const password = overrides.password || 'TestPassword123!';
  const fullName = overrides.fullName || `KYC Test User ${testId}`;
  const subscriptionPlan = overrides.subscriptionPlan || 'starter';
  
  const passwordHash = await bcrypt.hash(password, 12);
  const otp = '123456';
  const otpHash = await bcrypt.hash(otp, 8);
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const { rows } = await client.query(
      `INSERT INTO users
         (email, password_hash, full_name, email_verified, is_active, kyc_status, subscription_plan, subscription_cycle)
       VALUES ($1,$2,$3,TRUE,TRUE,'pending',$4::varchar,'monthly')
       RETURNING id, email, full_name`,
      [email, passwordHash, fullName, subscriptionPlan]
    );
    
    const user = rows[0];
    return { ...user, password };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Create KYC submission for a user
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
    
    const { rows } = await client.query(
      `INSERT INTO kyc_submissions
         (user_id, full_name, id_type, phone, kyc_data_hash,
          aadhaar_hash, pan_hash, doc_ipfs_hash, status, kyc_tier,
          kyc_type, entity_name, gstin, gstin_hash, business_pan, cin,
          signatory_designation, business_doc_ipfs_hash, consent_given, consent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending','phone',
               $9,$10,$11,$12,$13,$14,$15,$16,TRUE,NOW())
       RETURNING id, submitted_at`,
      [
        userId, fullName, idType, phone, `0x${kycDataHash}`,
        canonicalAadhaarHash, canonicalPanHash, docIpfsHash,
        kycType,
        overrides.entityName || null,
        overrides.gstin || null,
        overrides.gstin ? `0x${crypto.createHash('sha256').update(`gstin:${overrides.gstin.toUpperCase()}`).digest('hex')}` : null,
        overrides.businessPan || null,
        overrides.cin || null,
        overrides.signatoryDesignation || null,
        overrides.businessDocIpfsHash || null
      ]
    );
    
    await client.query(
      `UPDATE users SET kyc_status='submitted', full_name=$1, kyc_submission_id=$2, kyc_submitted_at=NOW(), kyc_type=$3 WHERE id=$4`,
      [fullName, rows[0].id, kycType, userId]
    );
    
    await client.query('COMMIT');
    return rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Approve KYC for a user
async function approveKYC(userId, submissionId, overrides = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const tier = overrides.tier || 'full';
    
    const { rows } = await client.query(
      `WITH sub_upd AS (
         UPDATE kyc_submissions
         SET status='approved', reviewed_at=NOW(), reviewed_by=$1, kyc_tier=$2, updated_at=NOW()
         WHERE id=$3 AND status='pending' AND deleted_at IS NULL
         RETURNING id, user_id, aadhaar_hash, pan_hash, kyc_data_hash, full_name, id_type
       ), usr_upd AS (
         UPDATE users SET
           kyc_status='verified', kyc_verified_at=NOW(),
           kyc_tier=$2,
           kyc_aadhaar_hash=COALESCE(sub_upd.aadhaar_hash, kyc_aadhaar_hash),
           kyc_pan_hash=COALESCE(sub_upd.pan_hash, kyc_pan_hash),
           kyc_data_hash=sub_upd.kyc_data_hash,
           updated_at=NOW()
         FROM sub_upd WHERE users.id=sub_upd.user_id
         RETURNING users.id, users.email, users.full_name, users.wallet_address
       )
       SELECT sub_upd.id as submission_id, sub_upd.user_id,
              usr_upd.email, usr_upd.full_name, usr_upd.wallet_address, sub_upd.kyc_data_hash
       FROM sub_upd JOIN usr_upd ON TRUE`,
       [overrides.adminId || userId, tier, submissionId]
    );
    
    if (!rows.length) {
      await client.query('ROLLBACK');
      throw new Error('Submission not found or already reviewed');
    }
    
    await client.query('COMMIT');
    
    // Invalidate user cache to ensure KYC status is refreshed
    const { invalidateUserCache } = require('./middleware/auth');
    await invalidateUserCache(userId);
    
    return rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Create a carbon credit project and batch
async function createTestCreditProject(overrides = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const projectId = overrides.projectId || `ET-TEST-${Date.now().toString(36).toUpperCase()}`;
    const developerId = overrides.developerId;
    
    // Create project
    const { rows: projectRows } = await client.query(
      `INSERT INTO projects
         (developer_id, name, project_code, standard, project_type,
          location, country, developer_name, ipfs_document_hash, created_at)
       VALUES ($1,$2,$3,$4::credit_standard,$5::project_type,$6,$7,$8,$9,NOW())
       RETURNING id`,
      [
        developerId,
        overrides.projectName || `Test Project ${projectId}`,
        projectId,
        overrides.standard || 'VCS',
        overrides.projectType || 'Renewable',
        overrides.location || 'Test Location, India',
        overrides.country || 'India',
        overrides.developerName || 'Test Developer',
        overrides.docIpfsHash || `Qm${crypto.randomBytes(32).toString('hex')}`
      ]
    );
    
    const projectDbId = projectRows[0].id;
    
    // Create batch
    const quantity = overrides.quantity || 1000;
    const registrySerial = overrides.registrySerial || `TEST-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const tokenId = overrides.tokenId || Math.floor(Math.random() * 1000000) + 100000;
    const batchNumber = overrides.batchNumber || `BATCH-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    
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
          ($1,$2,$3,$4,$5,
           $6,$7,$8,
           $9,$10,$11,
           $12,$13,$14,
           $15,$16,$17,$18,
           'approved',$19,
           $20,NOW(),'pooled')
       RETURNING id`,
      [
        developerId, projectDbId, overrides.projectName || `Test Project ${projectId}`, 
        overrides.location || 'Test Location, India', overrides.country || 'India',
        overrides.standard || 'VCS', overrides.projectType || 'Renewable', overrides.developerName || 'Test Developer',
        batchNumber, registrySerial, registrySerial,
        quantity, quantity, quantity,
        overrides.vintageYear || new Date().getFullYear() - 1,
        overrides.expiryDate || null,
        registrySerial,
        overrides.docIpfsHash || `Qm${crypto.randomBytes(32).toString('hex')}`,
        overrides.adminStatus || 'approved',
        tokenId
      ]
    );
    
    await client.query('COMMIT');
    return { projectId: projectDbId, batchId: batchRows[0].id, tokenId, registrySerial, quantity };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Create a ledger listing for a user's credits
async function createLedgerListing(sellerId, tokenId, batchId, amount, pricePerCredit) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const { rows } = await client.query(
      `INSERT INTO ledger_listings
         (seller_id, token_id, batch_id, amount, amount_remaining, price_per_credit_inr, expires_at)
       VALUES ($1,$2,$3,$4,$4,$5, NOW() + INTERVAL '30 days')
       RETURNING id`,
      [sellerId, tokenId, batchId, amount, pricePerCredit]
    );
    
    await client.query('COMMIT');
    return rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Clean up all test data
async function cleanupTestData() {
  const client = await pool.connect();
  try {
    // Delete in reverse dependency order
    await client.query(`DELETE FROM wallet_transactions WHERE notes LIKE '%${TEST_PREFIX}%'`);
    await client.query(`DELETE FROM retirements WHERE retired_by IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM trades WHERE idempotency_key LIKE '%${TEST_PREFIX}%'`);
    await client.query(`DELETE FROM ledger_listings WHERE seller_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM credit_ledger_balances WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM credit_ledger_entries WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM carbon_batches WHERE developer_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM projects WHERE developer_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM kyc_submissions WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM kyc_events WHERE actor_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM org_members WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM organisations WHERE owner_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM refresh_tokens WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM profile_activity_log WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    // Handle kyc_submissions reviewed_by FK by setting to NULL first
    await client.query(`UPDATE kyc_submissions SET reviewed_by = NULL WHERE reviewed_by IN (SELECT id FROM users WHERE email LIKE '%${TEST_PREFIX}%')`);
    await client.query(`DELETE FROM users WHERE email LIKE '%${TEST_PREFIX}%'`);
    
    console.log('[E2E] Test data cleaned up');
  } catch (e) {
    console.error('[E2E] Cleanup error:', e.message);
  } finally {
    client.release();
  }
}

// Verify database connection
async function verifyConnection() {
  try {
    const result = await pool.query('SELECT 1');
    console.log('[E2E] Database connection verified');
    return true;
  } catch (e) {
    console.error('[E2E] Database connection failed:', e.message);
    return false;
  }
}

// Helper to create Express app with all routes
function createTestApp() {
  const express = require('express');
  const cookieParser = require('cookie-parser');
  const authRoutes = require('./routes/auth');
  const kycRoutes = require('./routes/kyc');
  const walletRoutes = require('./routes/wallet');
  const portfolioRoutes = require('./routes/portfolio');
  
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/kyc', kycRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/portfolio', portfolioRoutes);
  return app;
}

// Login helper
async function login(app, email, password) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password });
  return res;
}

// Create admin user
async function createAdminUser() {
  const testId = `e2e_admin_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const email = `${testId}@test.example.com`;
  const password = 'TestPassword123!';
  const fullName = `Admin User ${testId}`;
  
  const passwordHash = await bcrypt.hash('TestPassword123!', 12);
  
  const { rows } = await safeQuery(
    `INSERT INTO users
       (email, password_hash, full_name, email_verified, is_active, role, kyc_status, kyc_verified_at)
     VALUES ($1,$2,$3,TRUE,TRUE,'admin','verified',NOW())
     RETURNING id, email, full_name, role`,
    [email, passwordHash, fullName]
  );
  
  return { ...rows[0], password: 'TestPassword123!' };
}

module.exports = {
  pool,
  safeQuery,
  withTransaction,
  createTestUser,
  createTestUserWithKYC,
  createKYCSubmission,
  approveKYC,
  createTestCreditProject,
  createLedgerListing,
  cleanupTestData,
  verifyConnection,
  TEST_PREFIX,
  generateTestId,
  createTestApp,
  login,
  createAdminUser,
};