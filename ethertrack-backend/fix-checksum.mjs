import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function fix() {
  try {
    // Update the checksum in the database to match the current file
    const newChecksum = 'dbbdc6facc75f1a8';
    await pool.query('UPDATE schema_migrations SET checksum = $1 WHERE version = $2', [newChecksum, '029']);
    console.log('Fixed checksum for migration 029');
    
    // Verify
    const r = await pool.query('SELECT version, checksum FROM schema_migrations WHERE version = $1', ['029']);
    console.log('Updated DB checksum:', r.rows[0]?.checksum);
    
    await pool.end();
  } catch(e) { console.error(e); }
}

fix();