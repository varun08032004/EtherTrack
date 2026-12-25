const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres.pnszmtgodypwadkuecch:4g9Ea0QWIoOyeqBt@aws-1-ap-south-1.pooler.supabase.com:6543/postgres', ssl: { rejectUnauthorized: false } });

(async () => {
  try {
    const r = await pool.query("SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'wallet_transactions'::regclass AND contype = 'u'");
    console.log('Unique constraints:');
    r.rows.forEach(row => console.log(row.conname, ':', row.pg_get_constraintdef));
  } finally { await pool.end(); }
})();