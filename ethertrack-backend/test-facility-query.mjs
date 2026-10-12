import 'dotenv/config';
import { safeQuery } from './db/pool.cjs';

async function test() {
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    
    // Test exact name match
    const r1 = await safeQuery(`
      SELECT f.*, ft.name as facility_type_name
      FROM facilities f
      LEFT JOIN facility_types ft ON f.facility_type_id = ft.type_id
      WHERE LOWER(f.name) = LOWER($1)
      AND f.org_id = $2
    `, ['Pune Manufacturing Plant', orgId]);
    console.log('Exact name match:', r1.rows);
    
    // Test normalized name match
    const r2 = await safeQuery(`
      SELECT f.*, ft.name as facility_type_name
      FROM facilities f
      LEFT JOIN facility_types ft ON f.facility_type_id = ft.type_id
      WHERE f.org_id = $1
    `, [orgId]);
    console.log('All facilities for org:', r2.rows.map(row => ({
      name: row.name,
      normalized: row.name.toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, '').replace(/[()]/g, '').replace(/[&]/g, 'and').replace(/[-]/g, '').trim()
    })));
    
  } catch(e) { console.error(e); }
}

test();