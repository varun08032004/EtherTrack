const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function test() {
  const client = await pool.connect();
  try {
    const tests = [
      ['kWh', 'MWh', '2024-01-15'],
      ['MWh', 'kWh', '2024-01-15'],
      ['kg', 't', '2024-01-15'],
      ['t', 'kg', '2024-01-15'],
      ['L', 'kL', '2024-01-15'],
      ['kL', 'L', '2024-01-15'],
      ['kg', 'g', '2024-01-15'],
    ];
    
    for (const [from, to, date] of tests) {
      try {
        const result = await client.query('SELECT * FROM get_conversion_at_date($1, $2, $3)', [from, to, date]);
        console.log(from, '->', to, ':', result.rows.length > 0 ? 'OK' : 'NO CONVERSION');
        if (result.rows.length > 0) {
          console.log('  multiplier:', result.rows[0].multiplier);
        }
      } catch (e) {
        console.log(from, '->', to, ': ERROR -', e.message);
      }
    }
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
test();