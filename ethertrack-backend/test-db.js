const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000
});

pool.query('SELECT 1 as test')
  .then(r => {
    console.log('Connection successful:', r.rows);
    return pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
  })
  .then(r => {
    console.log('Tables:');
    r.rows.forEach(row => console.log('  -', row.tablename));
    pool.end();
  })
  .catch(e => {
    console.error('Error:', e.message);
    console.error('Code:', e.code);
    pool.end();
  });