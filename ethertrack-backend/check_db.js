const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 1 });
pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name").then(r => {
  console.log('Tables:', r.rows.length);
  r.rows.forEach(row => console.log(' -', row.table_name));
  pool.end();
}).catch(e => console.error('Error:', e.message));