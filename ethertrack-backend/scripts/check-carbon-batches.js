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
  
  pool.end();
}

main().catch(e => { console.error(e); pool.end(); });