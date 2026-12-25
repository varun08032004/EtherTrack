require('dotenv').config({ path: '.env' });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const fetch = require('node-fetch');

const API = 'http://localhost:5000';
const BUYER_EMAIL = 'deshmukhvarun2004@gmail.com';
const BUYER_PASSWORD = '12345678';

let cookieJar = '';

async function login() {
  const res = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: BUYER_EMAIL, password: BUYER_PASSWORD }),
    credentials: 'include'  // Important: include cookies
  });
  
  // Extract cookie from response
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    cookieJar = setCookie;
    console.log('Cookie set:', setCookie.substring(0, 50) + '...');
  }
  
  const data = await res.json();
  console.log('Login response:', res.status, JSON.stringify(data).substring(0, 200));
  return res.ok;
}

async function getCSRF() {
  const res = await fetch(`${API}/api/auth/csrf`, {
    headers: { 'Cookie': cookieJar },
    credentials: 'include'
  });
  const data = await res.json();
  return data.csrfToken;
}

async function testTrade() {
  try {
    console.log('\n=== LOGIN ===');
    const loginOk = await login();
    if (!loginOk) {
      console.log('Login failed');
      return;
    }
    console.log('Login successful');
    
    const csrf = await getCSRF();
    console.log('CSRF token:', csrf);
    
    // Get listings first
    console.log('\n=== GET LISTINGS ===');
    const listingsRes = await fetch(`${API}/api/market/listings`, {
      headers: { 'Cookie': cookieJar },
      credentials: 'include'
    });
    const listingsData = await listingsRes.json();
    console.log('Listings count:', listingsData.listings?.length || 0);
    listingsData.listings?.forEach(l => console.log(`  Token ${l.tokenId}: ${l.projectName} - ${l.amount} credits @ ₹${l.pricePerUnitINR}`));
    
    const listing = listingsData.listings?.find(l => l.tokenId === 2);
    if (!listing) {
      console.log('No listing for token 2');
      return;
    }
    console.log('Selected listing:', listing.listingId, listing.projectName, listing.amount, 'credits @ ₹', listing.pricePerUnitINR);
    
    // Test 1: INR Wallet purchase
    console.log('\n=== TRADE 1: INR WALLET (10 credits) ===');
    const walletRes = await fetch(`${API}/api/trades/wallet-checkout`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf,
        'Cookie': cookieJar
      },
      credentials: 'include',
      body: JSON.stringify({
        listingId: listing.listingId,
        quantity: 10,
        pricePerCreditINR: listing.pricePerUnitINR,
        idempotencyKey: `wallet-test-${Date.now()}`
      })
    });
    const walletData = await walletRes.json();
    console.log('Wallet trade:', walletRes.status, walletData);
    
    if (!walletData.success) {
      console.log('Wallet trade failed!');
      return;
    }
    
    // Check state after trade 1
    await checkState('After Trade 1');
    
    // Test 2: Razorpay purchase
    console.log('\n=== TRADE 2: RAZORPAY (10 credits) ===');
    const checkoutRes = await fetch(`${API}/api/trades/checkout-order`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf,
        'Cookie': cookieJar
      },
      credentials: 'include',
      body: JSON.stringify({
        batchId: listing.batch_id,
        listingId: listing.listingId,
        quantity: 10,
        pricePerCreditINR: listing.pricePerUnitINR
      })
    });
    const checkoutData = await checkoutRes.json();
    console.log('Checkout order:', checkoutRes.status, checkoutData);
    
    if (!checkoutData.orderId) {
      console.log('Checkout failed!');
      return;
    }
    
    console.log('Razorpay order created:', checkoutData.orderId);
    console.log('To complete: Open Razorpay with this orderId and pay');
    console.log('Then call /api/trades/checkout-verify with the payment details');
    
    // Check final state
    await checkState('After Trade 2 (Razorpay pending)');
    
  } catch (e) {
    console.error('Error:', e.message);
  }
}

async function checkState(label) {
  try {
    console.log(`\n--- ${label} ---`);
    
    // Listing
    const listing = await pool.query("SELECT amount_remaining FROM ledger_listings WHERE token_id = 2 AND active = TRUE");
    console.log('Listing remaining:', listing.rows[0]?.amount_remaining);
    
    // Buyer balance
    const buyerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", ['45aced03-8164-44d8-9f39-c6bb828ba9cd']);
    console.log('Buyer INR:', buyerBal.rows[0]?.inr_balance);
    
    // Seller balance
    const sellerBal = await pool.query("SELECT inr_balance FROM users WHERE id = $1", ['706c67a4-de98-4a9a-9287-bed77d33b1a4']);
    console.log('Seller INR:', sellerBal.rows[0]?.inr_balance);
    
    // Ledger balances
    const ledger = await pool.query("SELECT user_id, token_id, balance FROM credit_ledger_balances WHERE token_id = 2");
    ledger.rows.forEach(r => console.log(`  Ledger: user=${r.user_id} bal=${r.balance}`));
    
    // Trades
    const trades = await pool.query("SELECT * FROM trades WHERE token_id = 2 ORDER BY created_at DESC LIMIT 5");
    trades.rows.forEach(t => console.log(`  Trade: ${t.id} qty=${t.quantity} status=${t.status} buyer_pays=${t.buyer_pays_inr} seller_gets=${t.seller_receives_inr} chain_status=${t.chain_status}`));
    
    // Certificates
    const certs = await pool.query("SELECT * FROM certificates WHERE token_id = 2 ORDER BY created_at DESC LIMIT 5");
    certs.rows.forEach(c => console.log(`  Cert: ${c.cert_id} type=${c.cert_type} user=${c.user_id}`));
    
  } catch (e) {
    console.error('Check state error:', e.message);
  }
}

testTrade().then(() => console.log('\n=== TEST COMPLETE ==='));