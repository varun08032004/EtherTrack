const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@localhost:54322/postgres' });

// Add missing columns
const columns = [
  'listing_id_onchain BIGINT',
  'price_per_credit_inr NUMERIC(20, 2)',
];

async function addColumns() {
  for (const col of columns) {
    try {
      await pool.query(`ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS ${col};`);
      console.log(`Added: ${col}`);
    } catch (e) {
      console.error(`Failed to add ${col}:`, e.message);
    }
  }
  await pool.end();
}

addColumns();