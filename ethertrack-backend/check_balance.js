const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres.pnszmtgodypwadkuecch:4g9Ea0QWIoOyeqBt@aws-1-ap-south-1.pooler.supabase.com:6543/postgres', ssl: { rejectUnauthorized: false } });

(async () => {
  try {
    const buyer = await pool.query("SELECT inr_balance FROM users WHERE id = $1", ['45aced03-8164-44d8-9f39-c6bb828ba9cd']);
    console.log('Buyer INR:', buyer.rows[0]?.inr_balance);
    
    const trades = await pool.query("SELECT id, quantity, buyer_pays_inr, seller_receives_inr, status FROM trades WHERE buyer_id = $1 ORDER BY created_at DESC", ['45aced03-8164-44d8-9f39-c6bb828ba9cd']);
    console.log('Buyer trades:');
    trades.rows.forEach(t => console.log('  ', t.id, t.quantity, t.buyer_pays_inr, t.status));
  } finally { await pool.end(); }
})();