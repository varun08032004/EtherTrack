const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
pool.query('SELECT version FROM schema_migrations ORDER BY version')
  .then(r => { console.log('Applied:', r.rows.map(x => x.version).join(', ')); pool.end(); })
  .catch(e => { console.error('Error:', e.message); pool.end(); });