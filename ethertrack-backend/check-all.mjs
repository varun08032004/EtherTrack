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
    const r = await pool.query('SELECT version, checksum FROM schema_migrations WHERE version IN (\'029\', \'031\', \'032\', \'040\', \'041\', \'043\')');
    console.log('DB checksums:', r.rows);
    
    const fs = require('fs');
    const crypto = require('crypto');
    
    const files = ['029_organizations_hierarchy.sql', '031_reporting_periods_base_years.sql', '032_activity_data_enhancements.sql', '040_add_input_hash.sql', '041_calculation_persistence_immutability.sql', '043_fix_trigger_delete.sql'];
    
    for (const f of files) {
      const content = readFileSync('db/migrations/' + f, 'utf8');
      const checksum = createHash('sha256').update(content).digest('hex').substring(0, 16);
      console.log(f, ':', checksum);
    }
  } catch(e) { console.error(e); }
  await pool.end();
}

check();