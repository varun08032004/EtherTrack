const fetch = require('node-fetch');
const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres.pnszmtgodypwadkuecch:4g9Ea0QWIoOyeqBt@aws-1-ap-south-1.pooler.supabase.com:6543/postgres', ssl: { rejectUnauthorized: false } });

async function checkState(label) {
  console.log('\n--- ' + label + ' ---');
  const listing = await pool.query('SELECT amount_remaining FROM ledger_listings WHERE token_id = 2 AND active = TRUE');
  console.log('Listing remaining:', listing.rows[0]?.amount_remaining);
  
  const buyerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", ['45aced03-8164-44d8-9f39-c6bb828ba9cd']);
  console.log('Buyer INR:', buyerBal.rows[0]?.inr_balance);
  
  const sellerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", ['706c67a4-de98-4a9a-9287-bed77d33b1a4']);
  console.log('Seller INR:', sellerBal.rows[0]?.inr_balance);
  
  const ledger = await pool.query("SELECT user_id, token_id, balance FROM credit_ledger_balances WHERE token_id = 2");
  ledger.rows.forEach(r => console.log('  Ledger: user=' + r.user_id + ' bal=' + r.balance));
  
  const trades = await pool.query("SELECT * FROM trades WHERE token_id = 2 ORDER BY created_at DESC LIMIT 5");
  trades.rows.forEach(t => console.log('  Trade: ' + t.id + ' qty=' + t.quantity + ' status=' + t.status + ' buyer_pays=' + t.buyer_pays_inr + ' seller_gets=' + t.seller_receives_inr + ' chain=' + t.chain_status));
  
  const certs = await pool.query("SELECT * FROM certificates WHERE token_id = 2 ORDER BY created_at DESC LIMIT 5");
  certs.rows.forEach(c => console.log('  Cert: ' + c.cert_id + ' type=' + c.cert_type + ' user=' + c.user_id));
}

async function test() {
  const fetch = require('node-fetch');

  // Login
  const loginRes = await fetch('http://127.0.0.1:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'deshmukhvarun2004@gmail.com', password: '12345678' }),
    credentials: 'include'
  });
  const cookie = loginRes.headers.get('set-cookie');
  console.log('Login cookie: YES');
  
  // Get CSRF
  const csrfRes = await fetch('http://127.0.0.1:5000/api/auth/csrf', {
    headers: { 'Cookie': cookie },
    credentials: 'include'
  });
  const csrfResCookie = csrfRes.headers.get('set-cookie');
  const csrfData = await csrfRes.json();
  const csrf = csrfData.csrfToken;
  console.log('CSRF from JSON:', csrf?.substring(0,20)+'...');
  
  const xsrfCookie = csrfResCookie?.split(',').find(c => c.trim().startsWith('XSRF-TOKEN='));
  const xsrfToken = xsrfCookie?.split('=')[1]?.split(';')[0];
  
  const listRes = await fetch('http://127.0.0.1:5000/api/market/listings', {
    headers: { 'Cookie': cookie },
    credentials: 'include'
  });
  const listings = await listRes.json();
  const listing = listings.listings?.find(l => l.tokenId === 2);
  console.log('Selected listing:', listing?.listingId);
  
  const combinedCookie = cookie + '; ' + csrfResCookie.split(',')[0];
  
  console.log('\n=== TRADE 1: INR WALLET (10 credits) ===');
  const walletRes = await fetch('http://127.0.0.1:5000/api/trades/wallet-checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': xsrfToken, 'Cookie': combinedCookie },
    credentials: 'include',
    body: JSON.stringify({
      listingId: listing.listingId,
      quantity: 10,
      pricePerCreditINR: listing.pricePerUnitINR,
      idempotencyKey: 'wallet-test-' + Date.now()
    })
  });
  const walletData = await walletRes.json();
  console.log('Wallet trade:', walletRes.status, walletData.success ? 'SUCCESS' : 'FAIL');
  if (!walletData.success) console.log('Response:', walletData);
  else console.log('Trade ID:', walletData.tradeId);
  
  await checkState('After Trade 1');
  
  // Trade 2: Razorpay
  console.log('\n=== TRADE 2: RAZORPAY (10 credits) ===');
  const checkoutRes = await fetch('http://127.0.0.1:5000/api/trades/checkout-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': xsrfToken, 'Cookie': cookie + '; ' + csrfResCookie.split(',')[0] },
    credentials: 'include',
    body: JSON.stringify({
      batchId: listing.batch_id,
      listingId: listing.listingId,
      quantity: 10,
      pricePerCreditINR: listing.pricePerUnitINR
    })
  });
  const checkoutData = await checkoutRes.json();
  console.log('Checkout:', checkoutRes.status, checkoutData.orderId ? 'ORDER CREATED' : 'FAILED');
  console.log('Order ID:', checkoutData.orderId);
  
  await checkState('After Trade 2 (Razorpay pending)');
}

async function checkState(label) {
  console.log('\n--- ' + label + ' ---');
  const listing = await pool.query('SELECT amount_remaining FROM ledger_listings WHERE token_id = 2 AND active = TRUE');
  console.log('Listing remaining:', listing.rows[0]?.amount_remaining);
  
  const buyerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", ['45aced03-8164-44d8-9f39-c6bb828ba9cd']);
  console.log('Buyer INR:', buyerBal.rows[0]?.inr_balance);
  
  const sellerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", ['706c67a4-de98-4a9a-9287-bed77d33b1a4']);
  console.log('Seller INR:', sellerBal.rows[0]?.inr_balance);
  
  const ledger = await pool.query("SELECT user_id, token_id, balance FROM credit_ledger_balances WHERE token_id = 2");
  ledger.rows.forEach(r => console.log('  Ledger: user=' + r.user_id + ' bal=' + r.balance));
  
  const trades = await pool.query("SELECT * FROM trades WHERE token_id = 2 ORDER BY created_at DESC LIMIT 5");
  trades.rows.forEach(t => console.log('  Trade: ' + t.id + ' qty=' + t.quantity + ' status=' + t.status + ' buyer_pays=' + t.buyer_pays_inr + ' seller_gets=' + t.seller_receives_inr + ' chain=' + t.chain_status));
  
  const certs = await pool.query("SELECT * FROM certificates WHERE token_id = 2 ORDER BY created_at DESC LIMIT 5");
  certs.rows.forEach(c => console.log('  Cert: ' + c.cert_id + ' type=' + c.cert_type + ' user=' + c.user_id));
}

test().then(() => console.log('\n=== TEST COMPLETE ===')).catch(console.error);