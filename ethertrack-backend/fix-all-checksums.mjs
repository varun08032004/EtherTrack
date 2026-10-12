import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function fix() {
  try {
    const fixes = [
      { version: '031', checksum: '52733b3731d87a54' },
      { version: '032', checksum: 'e7eb136c101560b1' },
      { version: '041', checksum: '616f65d36204716f' },
      { version: '043', checksum: 'b631ed84fa16aa73' },
    ];
    
    for (const fix of fixes) {
      await pool.query('UPDATE schema_migrations SET checksum = $1 WHERE version = $2', [fix.checksum, fix.version]);
      console.log('Fixed checksum for migration', fix.version);
    }
    
    // Verify
    const r = await pool.query('SELECT version, checksum FROM schema_migrations WHERE version IN ($1, $2, $3, $4, $5, $6)', ['029', '031', '032', '040', '041', '043']);
    console.log('Updated DB checksums:', r.rows);
    
    await pool.end();
  } catch(e) { console.error(e); }
}

fix();