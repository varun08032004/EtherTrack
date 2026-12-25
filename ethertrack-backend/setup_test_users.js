const { Pool } = require('pg');
require('dotenv').config({ path: '../.env' });
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function setupTestUsers() {
  try {
    const updates = [
      { email: 'free@test.com', plan: 'free', cycle: 'annual', balance: 10000000 },
      { email: 'starter@test.com', plan: 'starter', cycle: 'annual', balance: 10000000 },
      { email: 'growth@test.com', plan: 'growth', cycle: 'annual', balance: 10000000 },
      { email: 'corporate@test.com', plan: 'corporate', cycle: 'annual', balance: 10000000 },
      { email: 'company@test.com', plan: 'corporate', cycle: 'annual', balance: 100000000 }
    ];

    for (const u of updates) {
      await pool.query(`
        UPDATE users SET
          email_verified = true,
          subscription_plan = $1,
          subscription_cycle = $2,
          inr_balance = $3,
          updated_at = NOW()
        WHERE email = $4
      `, [u.plan, u.cycle, u.balance, u.email]);
      console.log('Updated ' + u.email);
    }

    const { rows } = await pool.query("SELECT email, subscription_plan, subscription_cycle, inr_balance FROM users WHERE email LIKE '%@test.com' OR email = 'company@test.com'");
    console.table(rows);

  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    pool.end();
  }
}

setupTestUsers();