const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' });

async function main() {
  // Check carbon_batches columns
  const carbonBatchesCols = await pool.query(`
    SELECT column_name, data_type, is_nullable 
    FROM information_schema.columns 
    WHERE table_name = 'carbon_batches' 
    ORDER BY ordinal_position
  `);
  console.log('=== carbon_batches columns ===');
  console.log(carbonBatchesCols.rows.map(r => `${r.column_name} (${r.data_type})`).join('\n'));
  
  // Check wallet_transactions columns
  const walletTxCols = await pool.query(`
    SELECT column_name, data_type, is_nullable 
    FROM information_schema.columns 
    WHERE table_name = 'wallet_transactions' 
    ORDER BY ordinal_position
  `);
  console.log('\n=== wallet_transactions columns ===');
  console.log(walletTxCols.rows.map(r => `${r.column_name} (${r.data_type})`).join('\n'));
  
  // Check projects columns
  const projectsCols = await pool.query(`
    SELECT column_name, data_type, is_nullable 
    FROM information_schema.columns 
    WHERE table_name = 'projects' 
    ORDER BY ordinal_position
  `);
  console.log('\n=== projects columns ===');
  console.log(projectsCols.rows.map(r => `${r.column_name} (${r.data_type})`).join('\n'));
  
  // Check seller_payouts columns
  const payoutsCols = await pool.query(`
    SELECT column_name, data_type, is_nullable 
    FROM information_schema.columns 
    WHERE table_name = 'seller_payouts' 
    ORDER BY ordinal_position
  `);
  console.log('\n=== seller_payouts columns ===');
  console.log(payoutsCols.rows.map(r => `${r.column_name} (${r.data_type})`).join('\n'));
  
  pool.end();
}

main().catch(e => { console.error(e); pool.end(); });