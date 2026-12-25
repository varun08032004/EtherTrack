// Pool test with app-like config
const { Pool } = require('pg');

const QUERY_TIMEOUT_MS = 15000;
const CONNECT_TIMEOUT_MS = 5000;
const IDLE_TIMEOUT_MS = 30000;
const MAX_CONNECTIONS = 10;

const isLocal = true;

const pool = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  ssl: false,
  max: MAX_CONNECTIONS,
  idleTimeoutMillis: IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  options: `--search_path=public --statement_timeout=${QUERY_TIMEOUT_MS}`,
});

console.log('Pool created with app-like config');

pool.on('connect', (client) => {
  console.log('[Pool] New client connected');
});

pool.on('error', (err) => {
  console.error('[Pool] Error:', err.message);
});

async function test() {
  console.log('Pool created');
  console.log('Pool totalCount:', pool.totalCount);
  console.log('Pool idleCount:', pool.idleCount);
  console.log('Pool waitingCount:', pool.waitingCount);
  
  // Get a client
  const client = await pool.connect();
  console.log('Client connected');
  
  // Test simple query
  const result1 = await pool.query('SELECT 1 as test');
  console.log('SELECT 1 result:', JSON.stringify(result1, null, 2));
  
  // Test INSERT with RETURNING
  const email = 'test-pool-' + Date.now() + '@test.example.com';
  const result2 = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, email_verified, is_active)
     VALUES ($1, $2, $3, TRUE, TRUE)
     RETURNING id, email`,
    [ 'test-pool-' + Date.now() + '@test.example.com', 'hash', 'Test User' ]
  );
  console.log('INSERT RETURNING result:', JSON.stringify(result2, null, 2));
  
  await pool.end();
}

test()
  .then(() => console.log('Done'))
  .catch(err => {
    console.error('Error:', err.message);
    console.error(err.stack);
  });