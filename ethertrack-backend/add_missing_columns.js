process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

async function addColumns() {
  try {
    // Add idempotency_key to wallet_transactions
    await pool.query('ALTER TABLE wallet_transactions ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100);');
    console.log('Added idempotency_key to wallet_transactions');
    
    // Add idempotency_key to trades
    await pool.query('ALTER TABLE trades ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100);');
    console.log('Added idempotency_key to trades');
    
    // Add missing columns to carbon_batches for submit-credit
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS project_name VARCHAR(500);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS project_location VARCHAR(500);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS country VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS standard VARCHAR(20);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS project_type VARCHAR(50);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS developer VARCHAR(255);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS quantity INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS total_credits INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS available_credits INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS vintage_year INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS expiry_date TIMESTAMP;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS registry_serial VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS doc_ipfs_hash VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT \'pending\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS admin_status VARCHAR(20) DEFAULT \'pending\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS credit_type VARCHAR(20) DEFAULT \'voluntary\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS cbam_eligible BOOLEAN DEFAULT false;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS acva_name VARCHAR(255);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS acva_date DATE;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS acva_status VARCHAR(50);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icm_registry_id VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS banking_status VARCHAR(20) DEFAULT \'available\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS corresponding_adjustment VARCHAR(20) DEFAULT \'none\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS sdg_tags JSONB;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icvcm_ccp_eligible BOOLEAN DEFAULT false;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icvcm_ccp_label VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icvcm_ccp_date DATE;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS registry_link VARCHAR(500);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS methodology_id VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS additionality_type VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS permanence_rating VARCHAR(20);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS co_benefits_verified BOOLEAN DEFAULT false;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS custody_model VARCHAR(20) DEFAULT \'pooled\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS project_name VARCHAR(500);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS project_location VARCHAR(500);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS country VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS standard VARCHAR(20);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS project_type VARCHAR(50);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS developer VARCHAR(255);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS quantity INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS total_credits INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS available_credits INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS vintage_year INTEGER;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS expiry_date TIMESTAMP;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS registry_serial VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS doc_ipfs_hash VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT \'pending\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS admin_status VARCHAR(20) DEFAULT \'pending\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS credit_type VARCHAR(20) DEFAULT \'voluntary\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS cbam_eligible BOOLEAN DEFAULT false;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS acva_name VARCHAR(255);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS acva_date DATE;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS acva_status VARCHAR(50);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icm_registry_id VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS banking_status VARCHAR(20) DEFAULT \'available\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS corresponding_adjustment VARCHAR(20) DEFAULT \'none\';');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS sdg_tags JSONB;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icvcm_ccp_eligible BOOLEAN DEFAULT false;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icvcm_ccp_label VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS icvcm_ccp_date DATE;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS registry_link VARCHAR(500);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS methodology_id VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS additionality_type VARCHAR(100);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS permanence_rating VARCHAR(20);');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS co_benefits_verified BOOLEAN DEFAULT false;');
    await pool.query('ALTER TABLE carbon_batches ADD COLUMN IF NOT EXISTS custody_model VARCHAR(20) DEFAULT \'pooled\';');
    
    console.log('All columns added successfully');
    await pool.end();
    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
}

addColumns();