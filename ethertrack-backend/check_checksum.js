const { pool } = require('./db/pool');

(async () => {
  try {
    const result = await pool.query("SELECT version, checksum FROM schema_migrations WHERE version = '030'");
    console.log('DB checksum:', result.rows[0]);
  } catch (e) {
    console.error(e.message);
  } finally {
    await pool.end();
  }
})();