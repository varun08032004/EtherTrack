require('dotenv').config({ path: '.env' });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  try {
    // Check current state
    const seller = '706c67a4-de98-4a9a-9287-bed77d33b1a4'; // Deshmukh Solar owner
    const buyer = '45aced03-8164-44d8-9f39-c6bb828ba9cd';   // deshmukhvarun2004@gmail.com
    
    // Check listing
    const listing = await pool.query("SELECT * FROM ledger_listings WHERE token_id = 2 AND active = TRUE AND amount_remaining >= 10");
    console.log('Active listing for token 2:', listing.rows);
    
    // Check buyer balance
    const buyerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", [buyer]);
    console.log('Buyer INR balance:', buyerBal.rows[0]?.inr_balance);
    
    // Check seller balance
    const sellerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", [seller]);
    console.log('Seller INR balance:', sellerBal.rows[0]?.inr_balance);
    
    // Check ledger balances
    const ledger = await pool.query("SELECT user_id, token_id, balance FROM credit_ledger_balances WHERE token_id = 2");
    console.log('Ledger balances for token 2:', ledger.rows);
    
  } finally { await pool.end(); }
})();