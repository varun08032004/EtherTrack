const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' });
pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name")
  .then(r => { console.log(r.rows.map(x => x.table_name).join('\n')); pool.end(); })
  .catch(e => { console.error(e); pool.end(); });