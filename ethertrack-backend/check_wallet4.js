const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 1 });

// Check for wallet addresses 0x4... and 0x5...
const wallet4 = '0x4' + '1'.repeat(39);
const wallet5 = '0x5' + '1'.repeat(39);

pool.query('SELECT id, email, wallet_address FROM users WHERE wallet_address IN ($1, $2)', [wallet4, wallet5]).then(r => {
  console.log('Users with wallet4 or wallet5:', r.rows.length);
  r.rows.forEach(row => console.log(' -', row.email, 'wallet:', row.wallet_address));
  pool.end();
}).catch(e => console.error('Error:', e.message));