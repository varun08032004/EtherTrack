const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 1 });

pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'users' AND table_schema = 'public' ORDER BY ordinal_position").then(r => {
  console.log('Users table columns:');
  r.rows.forEach(row => console.log(' -', row.column_name));
  pool.end();
}).catch(e => console.error('Error:', e.message));