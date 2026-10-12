import 'dotenv/config';
import { Pool } from 'pg';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function check() {
  try {
    const r = await pool.query('SELECT version, checksum FROM schema_migrations WHERE version = $1', ['029']);
    console.log('DB checksum:', r.rows[0]?.checksum);
    
    const content = readFileSync('db/migrations/029_organizations_hierarchy.sql', 'utf8');
    const checksum = createHash('sha256').update(content).digest('hex').substring(0, 16);
    console.log('File checksum:', checksum);
  } catch(e) { console.error(e); }
  await pool.end();
}

check();