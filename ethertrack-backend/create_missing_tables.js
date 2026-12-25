const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 1 });

async function createTables() {
  const client = await pool.connect();
  try {
    // Create user_bank_accounts table
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_bank_accounts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        account_name VARCHAR(255) NOT NULL,
        account_number VARCHAR(50) NOT NULL,
        ifsc VARCHAR(20) NOT NULL,
        bank_name VARCHAR(255) NOT NULL,
        is_default BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log('Created user_bank_accounts table');

    // Create index
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_user_bank_accounts_user_id ON user_bank_accounts(user_id);
    `);
    console.log('Created index on user_bank_accounts.user_id');

    // Create unique constraint for duplicate detection
    await client.query(`
      ALTER TABLE user_bank_accounts 
      ADD CONSTRAINT unique_user_bank_account 
      UNIQUE (user_id, account_number, ifsc);
    `);
    console.log('Added unique constraint on user_bank_accounts');

    console.log('All tables created successfully');
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

createTables();