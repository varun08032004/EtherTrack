import 'dotenv/config';
import { safeQuery } from './db/pool.cjs';

async function test() {
  try {
    const r = await safeQuery('SELECT facility_id, name, code, org_id FROM facilities');
    console.log('Facilities:', r.rows);
  } catch(e) { console.error(e); }
}

test();