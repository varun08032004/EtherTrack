const { Pool } = require('pg');
const pool = new Pool({ 
  connectionString: 'postgresql://postgres.pnszmtgodypwadkuecch:4g9Ea0QWIoOyeqBt@aws-1-ap-south-1.pooler.supabase.com:6543/postgres', 
  ssl: { rejectUnauthorized: false } 
});

async function checkIndexes() {
  // Check indexes on key tables
  const tables = ['trades', 'carbon_batches', 'retirements', 'certificates', 'ledger_listings', 'credit_ledger_balances', 'subscription_payments', 'users', 'kyc_documents'];
  
  for (const table of tables) {
    const { rows } = await pool.query(`
      SELECT indexname, indexdef 
      FROM pg_indexes 
      WHERE tablename = $1 
      ORDER BY indexname
    `, [table]);
    console.log(`\n=== ${table.toUpperCase()} INDEXES ===`);
    if (rows.length === 0) {
      console.log('  (no indexes)');
    } else {
      rows.forEach(r => console.log(`  ${r.indexname}: ${r.indexdef}`));
    }
  }
  
  await pool.end();
}
checkIndexes().catch(e => console.error(e));