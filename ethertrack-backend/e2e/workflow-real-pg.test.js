// E2E Test: Simple PG Test
const pg = require('pg');

describe('Real PG Test', () => {
  test('Real PG connects and queries', async () => {
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: false
    });
    
    const client = await pool.connect();
    
    const result = await client.query('SELECT 1 as test');
    console.log('Result:', result);
    
    expect(result.rows).toBeDefined();
    expect(result.rows.length).toBe(1);
    expect(result.rows[0].test).toBe(1);
    
    await pool.end();
  });
});