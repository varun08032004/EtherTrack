process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const { safeQuery } = require('./db/pool');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

async function test() {
  try {
    const testId = `test_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = `${testId}@test.example.com`;
    const passwordHash = await bcrypt.hash('TestPassword123!', 12);
    const result = await safeQuery(
      `INSERT INTO users
         (email, password_hash, full_name, email_verified, is_active, kyc_status)
       VALUES ($1,$2,$3,TRUE,TRUE,'pending')
       RETURNING id, email, full_name`,
      [email, passwordHash, `Test User ${testId}`]
    );
    console.log('Result:', result.rows);
  } catch (e) {
    console.error('Error:', e.message);
  }
}
test();