const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    // Check units table columns
    const cols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'units'");
    console.log('units columns:', cols.rows.map(r => r.column_name).join(', '));
    
    // Check units table for kWh and MWh
    const units = await client.query(`
      SELECT unit_id, unit_code, base_unit_id, multiplier_to_base, offset_value
      FROM units
      WHERE unit_code IN ('kWh', 'MWh', 'GJ', 'TJ')
    `);
    console.log('\n=== UNITS ===');
    console.log(JSON.stringify(units.rows, null, 2));
    
    // Check unit aliases
    const aliases = await client.query(`
      SELECT ua.alias, u.unit_code
      FROM unit_aliases ua
      JOIN units u ON ua.unit_id = u.unit_id
      WHERE ua.alias IN ('kWh', 'MWh', 'GJ', 'TJ') OR u.unit_code IN ('kWh', 'MWh', 'GJ', 'TJ')
    `);
    console.log('\n=== UNIT ALIASES ===');
    console.log(JSON.stringify(aliases.rows, null, 2));
    
    // Check unit conversions
    const conversions = await client.query(`
      SELECT from_unit, to_unit, multiplier, offset_value, methodology_template_code
      FROM unit_conversions
      WHERE from_unit IN ('kWh', 'MWh') OR to_unit IN ('kWh', 'MWh')
    `);
    console.log('\n=== UNIT CONVERSIONS ===');
    console.log(JSON.stringify(conversions.rows, null, 2));
    
  } finally { client.release(); await pool.end(); }
})();