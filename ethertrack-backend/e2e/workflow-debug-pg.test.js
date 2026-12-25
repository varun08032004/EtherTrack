// E2E Test: Debug PG Module
const pg = require('pg');

describe('Debug PG Module', () => {
  test('Check PG module', () => {
    console.log('pg module:', pg);
    console.log('pg.Pool:', pg.Pool);
    console.log('pg.Pool.name:', pg.Pool?.name);
    console.log('pg.Pool.prototype:', pg.Pool?.prototype);
    
    const pool = new pg.Pool();
    console.log('Pool instance:', pool);
    console.log('Pool constructor:', pool.constructor.name);
    
    expect(pg.Pool).toBeDefined();
  });
});