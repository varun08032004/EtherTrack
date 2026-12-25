const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    const units = await client.query(`
      SELECT unit_code, multiplier_to_base, base_unit_id
      FROM units WHERE unit_code IN ('kWh', 'MWh')
    `);
    console.log('Units:', JSON.stringify(units.rows, null, 2));
  } finally { client.release(); await pool.end(); }
})();