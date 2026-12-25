// Pool connection debug
require('dotenv').config({ path: '.env' });
process.env.NODE_ENV = 'test';

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  ssl: false,
  max: 5,
});

pool.on('connect', (client) => {
  console.log('[Pool] New client connected');
});

pool.on('error', (err) => {
  console.error('[Pool] Error:', err.message);
});

test('Pool connection debug', async () => {
  // Check pool status
  console.log('Pool totalCount:', pool.totalCount);
  console.log('Pool idleCount:', pool.idleCount);
  console.log('Pool waitingCount:', pool.waitingCount);
  
  // Get a client
  const client = await pool.connect();
  console.log('Client connected');
  
  // Check client process ID
  const pidResult = await client.query('SELECT pg_backend_pid()');
  console.log('Backend PID:', JSON.stringify(pidResult.rows));
  
  // Test query
  const result = await client.query('SELECT 1 as test');
  console.log('SELECT 1 result:', JSON.stringify(result, null, 2));
  
  client.release();
});

afterAll(async () => {
  await pool.end();
});