require('dotenv').config({path:'.env'});
const { safeQuery } = require('./db/pool');
const bcrypt = require('bcrypt');

async function test() {
  const email = 'test-' + Date.now() + '@test.example.com';
  const password = 'TestPassword123!';
  const fullName = 'Test User';
  
  const passwordHash = await bcrypt.hash(password, 12);
  const otp = '123456';
  const otpHash = await bcrypt.hash(otp, 8);
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  
  try {
    const { rows } = await safeQuery(
      `INSERT INTO users
         (email, password_hash, full_name, email_otp, email_otp_expires, otp_attempts, email_verified, is_active)
       VALUES ($1,$2,$3,$4,$5,0,TRUE,TRUE)
       RETURNING id, email, full_name`,
      [email, passwordHash, fullName, otpHash, otpExpires]
    );
    console.log('User created:', rows[0]);
  } catch (e) {
    console.error('Error:', e.message);
    console.error('Code:', e.code);
    console.error('Detail:', e.detail);
  }
}

test();