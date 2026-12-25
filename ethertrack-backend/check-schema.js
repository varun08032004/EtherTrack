const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

pool.query("SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name = 'emission_calculations' ORDER BY ordinal_position")
  .then(r => {
    console.log('emission_calculations columns:');
    r.rows.forEach(row => console.log(' ', row.column_name, row.data_type, row.column_default));
    pool.end();
  })
  .catch(e => { console.error(e); pool.end(); });