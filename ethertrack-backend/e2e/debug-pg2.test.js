// Raw pg test - minimal
const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  ssl: false,
});

console.log('Client created:', typeof client);
console.log('Client connect:', typeof client.connect);

client.connect()
  .then(() => {
    console.log('Connected!');
    return client.query('SELECT 1 as test');
  })
  .then(result => {
    console.log('Result:', JSON.stringify(result, null, 2));
    return client.end();
  })
  .catch(err => {
    console.error('Error:', err.message);
    console.error(err.stack);
  });