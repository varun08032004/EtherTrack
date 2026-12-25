// Minimal PostgreSQL diagnostic test
const pg = require('pg');

describe('PostgreSQL connectivity diagnostic', () => {
  let pool;

  beforeAll(() => {
    console.log('pg module:', typeof pg);
    console.log('pg.Pool:', typeof pg.Pool);
    console.log('pg.types:', pg.types);
    console.log('pg.types.getTypeParser:', typeof pg.types.getTypeParser);
  });

  test('pg module loads correctly', () => {
    expect(pg).toBeDefined();
    expect(pg.Pool).toBeDefined();
    expect(pg.types).toBeDefined();
    expect(pg.types.getTypeParser).toBeDefined();
  });

  test('Pool constructor works', () => {
    pool = new pg.Pool({
      host: 'localhost',
      port: 54322,
      database: 'postgres',
      user: 'postgres',
      password: 'postgres',
      max: 1,
    });
    expect(pool).toBeInstanceOf(pg.Pool);
  });

  test('Pool connects and executes SELECT 1', async () => {
    const client = await pool.connect();
    try {
      const result = await client.query('SELECT 1 as test');
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].test).toBe(1);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }
  });
});