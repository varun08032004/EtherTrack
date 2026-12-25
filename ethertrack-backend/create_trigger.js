const { Pool } = require('pg');

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false }, 
  max: 1 
});

async function createTrigger() {
  try {
    await pool.query(`
CREATE TRIGGER update_corporate_payment_links_updated_at
    BEFORE UPDATE ON corporate_payment_links
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
`);
    console.log('Trigger created successfully!');
  } catch (e) {
    console.log('Trigger:', e.message);
  }
  await pool.end();
}

createTrigger().catch(console.error);