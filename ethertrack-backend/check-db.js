require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
pool.query('SELECT count(*) as migrations FROM migrations')
  .then(r => console.log('Migrations:', r.rows[0].migrations))
  .catch(e => console.log('Error:', e.message));
pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")
  .then(r => console.log('Tables:', r.rows.length))
  .catch(e => console.log('Error:', e.message));
pool.end();