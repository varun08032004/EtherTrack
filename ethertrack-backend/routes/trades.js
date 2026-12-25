'use strict';
/**
 * routes/trades.js -- EtherTrack Production Settlement Engine v4 (MERGED)
 * -----------------------------------------------------------------------------
 * [CERT-OWNERSHIP] [NEW] Every completed purchase now issues a Certificate
 *                  of Ownership (see services/certificates.js), not just
 *                  retirements. Covers wallet-based (real transfer) and
 *                  ledger-based (wallet-free, pooled custody) buyers alike.
 * -----------------------------------------------------------------------------
 */

const router      = require('express').Router();
const Razorpay    = require('razorpay');
const crypto      = require('crypto');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { safeQuery: query, withTransaction } = require('../db/pool');
const { SettlementEngine } = require('../src/services/settlement/SettlementEngine');
const { PaymentService } = require('../src/services/payment/PaymentService');
const { authenticate, requireKYC }          = require('../middleware/auth');
const { createNotification }                = require('./notifications');
const chainLogger                           = require('../services/chainLogger');
const { generateTradeInvoice, generateTradeBill, serveTradeInvoice, getGSTType } = require('../services/invoice');
const { pdfQueue } = require('../services/pdfQueue');
const { sendCreditsSoldEmail } = require('../services/email');
const { issueOwnershipCertificate } = require('../services/certificates');
const { generateIdempotencyLockKey, acquireAdvisoryLockInt } = require('../lib/advisoryLock');
const { TradeService } = require('../src/services/trade/TradeService');
const { ListingService } = require('../src/services/listing/ListingService');
const { getEffectiveBuyerFeeBps, getEffectiveSellerFeeBps } = require('../services/pricing');

const settlementEngine = new SettlementEngine();
const tradeService = new TradeService(settlementEngine, new ListingService());
const paymentService = new PaymentService();

const logger = require('../services/logger');

// ── Request logger middleware with correlation ID ───────────────────────────────
router.use((req, _res, next) => {
  req.log = logger.child({
    requestId: req.requestId,
    userId: req.user?.id,
    path: req.path,
    method: req.method,
  });
  next();
});

// ── Razorpay with circuit breaker ────────────────────────────────────
const { getBreaker } = require('../lib/circuitBreaker');
const razorpayBreaker = getBreaker('razorpay', {
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 30000
});

let _razorpay = null;
const getRazorpay = () => {
  if (_razorpay) return _razorpay;
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)
    throw new Error('Razorpay keys not configured');
  _razorpay = new Razorpay({
    key_id:     process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
  return _razorpay;
};

const withRazorpay = (fn) => razorpayBreaker.execute(async () => {
  const rzp = getRazorpay();
  return fn(rzp);
});

const GST_RATE          = 0.18;
const COMPANY_USER_ID   = process.env.COMPANY_USER_ID;
const MAX_SLIPPAGE      = 0.01;

const tradeLimiter = rateLimit({
  windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => req.user?.id ?? ipKeyGenerator(req),
  handler: (req, res) =>
    res.status(429).json({ error: 'Too many trade attempts. Please wait.' }),
});
const readLimiter = rateLimit({
  windowMs: 60_000, max: 120,
  keyGenerator: req => req.user?.id ?? ipKeyGenerator(req),
});

let _cachedRate    = 280000;
let _lastFetchedAt = 0;
const RATE_TTL_MS  = 60_000;

const getLiveETHRate = async () => {
  const now = Date.now();
  if (now - _lastFetchedAt < RATE_TTL_MS) return _cachedRate;
  try {
    const ctrl    = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 3000);
    const res     = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=inr',
      { signal: ctrl.signal }
    );
    clearTimeout(timeout);
    const data = await res.json();
    if (data?.ethereum?.inr) {
      _cachedRate    = data.ethereum.inr;
      _lastFetchedAt = now;
      await query(`INSERT INTO eth_inr_rates (rate, source) VALUES ($1, 'coingecko')`,
        [_cachedRate]).catch(() => {});
    }
  } catch {}
  return _cachedRate;
};

// Dynamic fee calculation based on user subscription plans
// Platform fee: 0.75% from buyer + 0.75% from seller = 1.5% total
// GST: 18% on buyer's fee (0.75% * 18% = 0.135%) + 18% on seller's fee (0.75% * 18% = 0.135%)
async function calcFees(subtotalINR, buyerId, sellerId) {
  const { rows: users } = await query(
    `SELECT id, subscription_plan FROM users WHERE id IN ($1, $2)`,
    [buyerId, sellerId]
  );
  const buyerPlan = users.find(u => u.id === buyerId)?.subscription_plan || 'starter';
  const sellerPlan = users.find(u => u.id === sellerId)?.subscription_plan || 'starter';
  
  const [buyerFeePct, sellerFeePct] = await Promise.all([
    getEffectiveBuyerFeePercent(buyerPlan, 'annual', require('./subscription').PLAN_CONFIG).catch(() => 0.0075), // 0.75% = 0.0075
    getEffectiveSellerFeePercent(sellerPlan, 'annual', require('./subscription').PLAN_CONFIG).catch(() => 0.0075)  // 0.75% = 0.0075
  ]);
  
  console.log('[calcFees]', { subtotalINR, buyerPlan, sellerPlan, buyerFeePct, sellerFeePct });
  
  // Platform fees (strictly using percentages with 5 decimals)
  const buyerFeePctExact = parseFloat(buyerFeePct.toFixed(5));
  const sellerFeePctExact = parseFloat(sellerFeePct.toFixed(5));
  const GST_RATE_EXACT = 0.18; // 18% = 0.18
  
  const buyerFeeINR    = parseFloat((subtotalINR * buyerFeePctExact).toFixed(2));
  const sellerFeeINR   = parseFloat((subtotalINR * sellerFeePctExact).toFixed(2));
  
  // GST on each party's fee separately (18% on each party's platform fee)
  const buyerGstINR    = parseFloat((buyerFeeINR * 0.18).toFixed(2));
  const sellerGstINR   = parseFloat((sellerFeeINR * 0.18).toFixed(2));
  
  const totalFeeINR    = parseFloat((buyerFeeINR + sellerFeeINR).toFixed(2));
  const totalGstINR    = parseFloat((buyerGstINR + sellerGstINR).toFixed(2));
  const buyerPaysINR   = parseFloat((subtotalINR + buyerFeeINR + buyerGstINR).toFixed(2));
  const sellerGetsINR  = parseFloat((subtotalINR - sellerFeeINR - sellerGstINR).toFixed(2));
  const platformNetINR = parseFloat((totalFeeINR - (buyerGstINR + sellerGstINR)).toFixed(2));
  
  return { buyerFeeINR, sellerFeeINR, totalFeeINR, gstINR: totalGstINR, buyerPaysINR, sellerGetsINR, platformNetINR };
}

async function checkIdempotency(userId, key, client) {
  if (!key) return null;
  const target = client || query;
  const { rows } = await target(
    `SELECT id, buyer_pays_inr FROM trades
     WHERE buyer_id = $1 AND idempotency_key = $2 AND status = 'completed' LIMIT 1`,
    [userId, key]
  );
  return rows[0] || null;
}

async function fireTradeInvoice({ tradeId, buyerId, projectName, standard, registrySerial, qty, subtotalINR, fees, paymentMode }) {
  try {
    const { rows: userRows } = await query(
      `SELECT full_name, email FROM users WHERE id = $1`, [buyerId]
    );
    const user = userRows[0] || {};
    const { generateTradeInvoice } = require('../services/invoice');
    await generateTradeInvoice({
      tradeId,
      buyerName:   user.full_name || '',
      buyerEmail:  user.email     || '',
      projectName,
      standard,
      registrySerial,
      qty,
      subtotalINR,
      buyerFeeINR:   fees.buyerFeeINR,
      gstINR:        fees.gstINR,
      totalPaidINR:  fees.buyerPaysINR,
      paymentMode,
    });
  } catch (err) {
    req.log.error('[trades/fireTradeInvoice] failed (trade unaffected):', err.message);
  }
}

async function fireTradeBill({ tradeId, buyerId, projectName, standard, registrySerial, qty, subtotalINR, fees, txHash, ethRate, totalETH }) {
  try {
    const { rows: userRows } = await query(
      `SELECT full_name, email FROM users WHERE id = $1`, [buyerId]
    );
    const user = userRows[0] || {};
    const { generateTradeBill } = require('../services/invoice');
    await generateTradeBill({
      tradeId,
      buyerName:   user.full_name || '',
      buyerEmail:  user.email     || '',
      projectName,
      standard,
      registrySerial,
      qty,
      subtotalINR,
      buyerFeeINR:  fees.buyerFeeINR,
      totalPaidINR: fees.buyerPaysINR,
      txHash,
      ethRate,
      totalETH,
    });
  } catch (err) {
    req.log.error('[trades/fireTradeBill] failed (trade unaffected):', err.message);
  }
}

router.get('/eth-rate', readLimiter, async (req, res) => {
  try {
    const rate = await getLiveETHRate();
    res.json({ rate, source: 'coingecko', cachedAt: new Date(_lastFetchedAt).toISOString() });
  } catch {
    res.json({ rate: _cachedRate, source: 'cache' });
  }
});

router.post('/record', (req, res) => {
  res.status(410).json({
    error: 'Deprecated. Use /api/trades/checkout-order + /api/trades/checkout-verify',
    migration: 'https://docs.ethertrack.in/migration/settlement-engine'
  });
});

router.post('/checkout-order', authenticate, requireKYC, tradeLimiter, async (req, res) => {
  const { batchId, listingId, quantity, pricePerCreditINR } = req.body;

  if (!batchId || !quantity || !pricePerCreditINR)
    return res.status(400).json({ error: 'batchId, quantity, pricePerCreditINR required' });

  if (listingId == null) {
    return res.status(400).json({
      error: 'This batch is not yet listed on-chain. Ask the seller to list it before it can be purchased.',
    });
  }

  const qty          = parseInt(quantity);
  const pricePerCredit = parseFloat(pricePerCreditINR);
  if (!qty || qty <= 0)               return res.status(400).json({ error: 'Invalid quantity' });
  if (!pricePerCredit || pricePerCredit <= 0) return res.status(400).json({ error: 'Invalid price' });

  try {
    const { rows: batches } = await query(
      `SELECT cb.*, u.id AS seller_id, u.wallet_address AS seller_wallet
       FROM carbon_batches cb JOIN users u ON u.id = cb.developer_id
       WHERE cb.id = $1`, [batchId]
    );
    if (!batches.length) return res.status(404).json({ error: 'Batch not found' });
    const batch = batches[0];

    if (batch.seller_id === req.user.id)
      return res.status(400).json({ error: 'Cannot buy your own listing' });
    if (batch.available_credits < qty)
      return res.status(400).json({ error: `Only ${batch.available_credits} credits available` });

    // Generate quote via SettlementEngine for proper fee calculation
    const quote = await settlementEngine.generateQuote(listingId, qty, req.user.id, 'razorpay');

    // Store quote in session/DB for verification step
    const quoteId = quote.quoteId;
    await query(
      `INSERT INTO trade_quotes (quote_id, listing_id, buyer_id, quantity, execution_price, currency,
           buyer_gross, buyer_fee, buyer_tax, buyer_total_debit,
           seller_gross, seller_fee, seller_tax, seller_net_credit,
           platform_revenue, platform_tax_liability, expires_at, idempotency_key, payment_mode)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT (quote_id) DO UPDATE SET
         quantity = EXCLUDED.quantity,
         execution_price = EXCLUDED.execution_price,
         buyer_gross = EXCLUDED.buyer_gross,
         buyer_fee = EXCLUDED.buyer_fee,
         buyer_tax = EXCLUDED.buyer_tax,
         buyer_total_debit = EXCLUDED.buyer_total_debit,
         seller_gross = EXCLUDED.seller_gross,
         seller_fee = EXCLUDED.seller_fee,
         seller_tax = EXCLUDED.seller_tax,
         seller_net_credit = EXCLUDED.seller_net_credit,
         platform_revenue = EXCLUDED.platform_revenue,
         platform_tax_liability = EXCLUDED.platform_tax_liability,
         expires_at = EXCLUDED.expires_at,
         updated_at = NOW()`,
      [
        quote.quoteId, quote.listingId, req.user.id, quote.quantity, quote.executionPrice, quote.currency,
        quote.buyerGross, quote.buyerFee, quote.buyerTax, quote.buyerTotalDebit,
        quote.sellerGross, quote.sellerFee, quote.sellerTax, quote.sellerNetCredit,
        quote.platformRevenue, quote.platformTaxLiability, quote.expiresAt, quote.idempotencyKey, 'razorpay'
      ]
    ).catch(() => {
      // Table might not exist yet, continue without storing quote
    });

    // Create Razorpay order with explicit auto-capture via PaymentService
    const { rows: sellerRows } = await query(
      `SELECT u.razorpay_fund_account_id
       FROM users u WHERE u.id = $1`, [batch.seller_id]
    );
    const sellerFundAccount = sellerRows[0]?.razorpay_fund_account_id;

    const transfers = [];
    if (sellerFundAccount) {
      transfers.push({
        account:  sellerFundAccount,
        amount:   Math.round(quote.sellerNetCredit * 100),
        currency: 'INR',
        notes: { trade_batch_id: batchId, project_name: batch.project_name, quantity: String(qty) },
        on_hold: 0,
      });
    }

    const paymentId = quote.idempotencyKey; // Use idempotency key as payment ID
    const orderResult = await paymentService.createRazorpayOrder({
      paymentId,
      amount:   Math.round(quote.buyerTotalDebit * 100),
      buyerId: req.user.id,
      sellerId: batch.seller_id,
      transfers,
      paymentCapture: true, // Explicit auto-capture
      notes: {
        buyer_id: String(req.user.id), seller_id: String(batch.seller_id),
        batch_id: String(batchId), quantity: String(qty),
        price_per_credit: String(pricePerCredit), payment_mode: 'direct_razorpay',
        quote_id: quoteId,
      },
    });

    await query(
      `INSERT INTO razorpay_checkout_orders
         (razorpay_order_id, buyer_id, seller_id, batch_id, listing_id,
           quantity, price_per_credit_inr, subtotal_inr,
           buyer_pays_inr, seller_gets_inr, total_fee_inr, gst_inr,
           status, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending',NOW())`,
      [orderResult.orderId, req.user.id, batch.seller_id, batchId, listingId || null,
       qty, pricePerCredit, quote.buyerGross,
       quote.buyerTotalDebit, quote.sellerNetCredit, quote.platformRevenue, quote.platformTaxLiability]
    );

    return res.json({
      orderId: orderResult.orderId, amount: orderResult.amount, currency: orderResult.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      buyerPaysINR: quote.buyerTotalDebit, sellerGetsINR: quote.sellerNetCredit,
      totalFeeINR: quote.platformRevenue, gstINR: quote.platformTaxLiability,
      quoteId: quote.quoteId,
      idempotencyKey: quote.idempotencyKey,
    });
  } catch (e) {
    req.log.error('[trades/checkout-order]', e.message);
    return res.status(500).json({ error: e.message || 'Failed to create order' });
  }
});

router.post('/checkout-verify', authenticate, requireKYC, tradeLimiter, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, idempotencyKey, quoteId } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature)
    return res.status(400).json({ error: 'razorpay_order_id, razorpay_payment_id, razorpay_signature required' });

  const { rows: orders } = await query(
    `SELECT * FROM razorpay_checkout_orders WHERE razorpay_order_id = $1 AND buyer_id = $2`,
    [razorpay_order_id, req.user.id]
  );
  if (!orders.length) return res.status(404).json({ error: 'Order not found' });
  const order = orders[0];
  if (order.status === 'verified' || order.status === 'completed')
    return res.json({ success: true, tradeId: order.trade_id, idempotent: true });

  // Idempotency check on checkout order itself (prevents duplicate trade creation)
  if (order.trade_id) {
    return res.json({ success: true, tradeId: order.trade_id, idempotent: true });
  }

  // Load quote if provided
  let quote = null;
  if (quoteId) {
    const { rows: quotes } = await query(
      `SELECT * FROM trade_quotes WHERE quote_id = $1 AND buyer_id = $2 AND expires_at > NOW()`,
      [quoteId, req.user.id]
    );
    if (quotes.length) quote = quotes[0];
  }

  const existing = await checkIdempotency(req.user.id, idempotencyKey);
  if (existing) return res.json({ success: true, tradeId: existing.id, idempotent: true });

  try {
    // Verify payment with Razorpay (signature + actual payment status)
    const verification = await paymentService.verifyRazorpayPayment(
      order.id, // paymentId is the checkout order id
      razorpay_payment_id,
      razorpay_signature
    );

    if (!verification.verified) {
      // Payment not successful (failed, pending, etc.)
      return res.status(400).json({ 
        error: 'Payment not successful', 
        razorpayStatus: verification.razorpayStatus 
      });
    }

    // Create trade via TradeService (state = CREATED initially)
    const trade = await tradeService.createTrade(quote, req.user.id, {
      razorpayOrderId: razorpay_order_id,
    });

    // Transition trade to VALIDATED state (payment verified, awaiting fund reservation)
    await settlementEngine.transitionToValidated(trade.tradeId);

    // Update checkout order with trade ID and verified status (atomic with trade creation)
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE razorpay_checkout_orders
         SET status = 'verified', trade_id = $1, razorpay_payment_id = $2, verified_at = NOW()
         WHERE razorpay_order_id = $3`,
        [trade.tradeId, razorpay_payment_id, razorpay_order_id]
      );
    });

    // The settlement processor will handle the rest of the state transitions
    // Return immediately - settlement is async
    return res.json({
      success: true,
      tradeId: trade.tradeId,
      status: 'VALIDATED',
      message: 'Payment verified. Funds reservation in progress.',
    });
  } catch (e) {
    req.log.error('[trades/checkout-verify]', e.message);
    return res.status(e.statusCode || 500).json({ error: e.message || 'Trade settlement failed' });
  }
});

router.post('/wallet-checkout', authenticate, requireKYC, tradeLimiter, async (req, res) => {
  const { listingId, quantity, pricePerCreditINR, idempotencyKey } = req.body;

  if (!listingId || !quantity || !pricePerCreditINR)
    return res.status(400).json({ error: 'listingId, quantity, pricePerCreditINR required' });

  const qty = parseInt(quantity);
  const pricePerCredit = parseFloat(pricePerCreditINR);
  if (!qty || qty <= 0) return res.status(400).json({ error: 'Invalid quantity' });
  if (!pricePerCredit || pricePerCredit <= 0) return res.status(400).json({ error: 'Invalid pricePerCreditINR' });

  // Generate idempotency key if not provided
  const idemKey = idempotencyKey || `wallet:${req.user.id}:${listingId}:${qty}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

  // Check for existing trade with same idempotency key
  const existing = await checkIdempotency(req.user.id, idemKey);
  if (existing) {
    return res.json({ success: true, tradeId: existing.id, idempotent: true });
  }

  try {
    // Generate quote via SettlementEngine
    const quote = await settlementEngine.generateQuote(listingId, qty, req.user.id, 'inr_wallet');

    // Store quote for verification step
    const quoteId = quote.quoteId;
    await query(
      `INSERT INTO trade_quotes (quote_id, listing_id, buyer_id, quantity, execution_price, currency,
           buyer_gross, buyer_fee, buyer_tax, buyer_total_debit,
           seller_gross, seller_fee, seller_tax, seller_net_credit,
           platform_revenue, platform_tax_liability, expires_at, idempotency_key, payment_mode)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (quote_id) DO UPDATE SET
         quantity = EXCLUDED.quantity,
         execution_price = EXCLUDED.execution_price,
         buyer_gross = EXCLUDED.buyer_gross,
         buyer_fee = EXCLUDED.buyer_fee,
         buyer_tax = EXCLUDED.buyer_tax,
         buyer_total_debit = EXCLUDED.buyer_total_debit,
         seller_gross = EXCLUDED.seller_gross,
         seller_fee = EXCLUDED.seller_fee,
         seller_tax = EXCLUDED.seller_tax,
         seller_net_credit = EXCLUDED.seller_net_credit,
         platform_revenue = EXCLUDED.platform_revenue,
         platform_tax_liability = EXCLUDED.platform_tax_liability,
         expires_at = EXCLUDED.expires_at,
         updated_at = NOW()`,
      [
        quote.quoteId, quote.listingId, req.user.id, quote.quantity, quote.executionPrice, quote.currency,
        quote.buyerGross, quote.buyerFee, quote.buyerTax, quote.buyerTotalDebit,
        quote.sellerGross, quote.sellerFee, quote.sellerTax, quote.sellerNetCredit,
        quote.platformRevenue, quote.platformTaxLiability, quote.expiresAt, quote.idempotencyKey, 'inr_wallet'
      ]
    ).catch(() => {});

    // Create trade via TradeService (state = CREATED)
    const trade = await tradeService.createTrade(quote, req.user.id, {});

    // The settlement processor will handle the state transitions
    // For INR wallet, the processor will immediately transition to FUNDS_RESERVED
    return res.json({
      success: true,
      tradeId: trade.tradeId,
      status: 'CREATED',
      message: 'Trade created. Settlement in progress.',
    });
  } catch (e) {
    req.log.error('[trades/wallet-checkout]', e.message);
    return res.status(e.statusCode || 500).json({ error: e.message || 'Trade settlement failed' });
  }
});

router.post('/record-eth', authenticate, requireKYC, tradeLimiter, async (req, res) => {
  const { batchId, listingId, quantity, txHash, pricePerCreditINR, idempotencyKey } = req.body;

  if (!batchId || !quantity || !txHash || !pricePerCreditINR)
    return res.status(400).json({ error: 'batchId, quantity, txHash, pricePerCreditINR required' });

  const qty = parseInt(quantity);
  const pricePerCredit = parseFloat(pricePerCreditINR);
  if (!qty || qty <= 0) return res.status(400).json({ error: 'Invalid quantity' });
  if (!pricePerCredit || pricePerCredit <= 0) return res.status(400).json({ error: 'Invalid pricePerCreditINR' });

  const idemKey = idempotencyKey || `eth:${req.user.id}:${batchId}:${qty}:${txHash}`;

  // Check for existing trade with same idempotency key
  const existing = await checkIdempotency(req.user.id, idemKey);
  if (existing) {
    return res.json({ success: true, tradeId: existing.id, idempotent: true });
  }

  // Verify the on-chain transaction first
  const verification = await chainLogger.verifyTradeOnChain({
    dbTradeId: null,
    tokenId: 0, // Will be fetched from batch
    quantity: qty,
    pricePerCreditINR: pricePerCredit,
    paymentMode: 'eth',
    buyerWallet: req.user.wallet_address,
    sellerWallet: null, // Will be fetched from batch
    settledAt: new Date(),
  });

  if (!verification.valid) {
    return res.status(400).json({ error: `On-chain verification failed: ${verification.error}` });
  }

  try {
    const { rows: batches } = await query(
      `SELECT cb.*, u.id AS seller_id, u.wallet_address AS seller_wallet
       FROM carbon_batches cb JOIN users u ON u.id = cb.developer_id
       WHERE cb.id = $1`, [batchId]
    );
    if (!batches.length) return res.status(404).json({ error: 'Batch not found' });
    const batch = batches[0];

    if (batch.seller_id === req.user.id)
      return res.status(400).json({ error: 'Cannot buy your own listing' });
    if (batch.available_credits < qty)
      return res.status(400).json({ error: `Only ${batch.available_credits} credits available` });

    const ethRate = await getLiveETHRate();
    const subtotalINR = parseFloat((pricePerCredit * qty).toFixed(2));
    const fees = await calcFees(subtotalINR, req.user.id, batch.seller_id);

    // Generate quote and create trade via SettlementEngine
    const quote = await settlementEngine.generateQuote(listingId, qty, req.user.id, 'eth');
    const trade = await tradeService.createTrade(quote, req.user.id, { 
      paymentMode: 'eth', 
      ethTxHash: txHash, 
      idempotencyKey: idemKey 
    });

    // Execute settlement (chain already confirmed)
    await settlementEngine.transitionToFundsReserved(trade.tradeId);
    await settlementEngine.transitionToCreditsReserved(trade.tradeId);
    await settlementEngine.transitionToSettlementPending(trade.tradeId);
    await settlementEngine.transitionToCreditTransferSubmitted(trade.tradeId, []);
    await settlementEngine.transitionToCreditTransferConfirmed(trade.tradeId);
    await settlementEngine.transitionToPaymentSettled(trade.tradeId, { 
      providerReference: txHash, 
      capturedAt: new Date() 
    });
    await settlementEngine.transitionToFeesCollected(trade.tradeId);
    await settlementEngine.transitionToSellerPaid(trade.tradeId);
    await settlementEngine.transitionToBuyerCredited(trade.tradeId);
    await settlementEngine.transitionToSettled(trade.tradeId);

    // Update chain status
    await query(
      `UPDATE trades SET chain_status = 'confirmed', chain_tx_hash = $1, chain_block = $2 WHERE id = $3`,
      [verification.loggedAtBlock || 0, verification.loggedAtBlock || 0, trade.tradeId]
    );

    const { rows: buyerRows } = await query('SELECT inr_balance FROM users WHERE id = $1', [req.user.id]);

    return res.json({
      success: true,
      tradeId: trade.tradeId,
      quantity: qty,
      pricePerCredit,
      subtotalINR,
      ...fees,
      ethRate,
      txHash,
      chainLogging: 'verified',
      message: `Trade completed -- ${qty} credits purchased via ETH`,
    });
  } catch (e) {
    req.log.error('[trades/record-eth]', e.message);
    return res.status(e.statusCode || 500).json({ error: e.message || 'Trade settlement failed' });
  }
});

router.get('/:id/verify', readLimiter, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT t.*, cb.token_id FROM trades t
       LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       WHERE t.id = $1`, [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Trade not found' });
    const t = rows[0];

    const result = await chainLogger.verifyTradeOnChain({
      dbTradeId:         t.id,
      tokenId:           t.token_id,
      quantity:          t.quantity,
      pricePerCreditINR: t.price_per_credit_inr,
      paymentMode:       t.payment_mode,
      buyerWallet:       t.buyer_wallet,
      sellerWallet:      t.seller_wallet,
      settledAt:         t.inr_settlement_at || t.created_at,
    });

    return res.json({
      tradeId:     t.id,
      paymentMode: t.payment_mode,
      quantity:    t.quantity,
      priceINR:    t.price_per_credit_inr,
      status:      t.status,
      chainStatus: t.chain_status,
      chainTxHash: t.chain_tx_hash,
      chainBlock:  t.chain_block,
      onChainVerification: result,
      verifiedAt:  new Date().toISOString(),
    });
  } catch (e) {
    req.log.error('[trades/verify]', e.message);
    return res.status(500).json({ error: 'Verification failed', detail: e.message });
  }
});

router.get('/:id/invoice', authenticate, readLimiter, async (req, res) => {
  await serveTradeInvoice(req, res);
});

router.get('/history', authenticate, readLimiter, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT t.*,
              CASE WHEN t.buyer_id = $1 THEN 'Buy' ELSE 'Sell' END AS type,
              cb.project_name, cb.standard, cb.registry_serial AS serial_number,
              cb.project_type, cb.project_location AS location,
              t.chain_tx_hash, t.chain_status, t.chain_block,
              t.trade_invoice_number IS NOT NULL AS has_invoice,
              t.trade_invoice_generated_at
       FROM trades t
       LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       WHERE t.buyer_id = $1 OR t.seller_id = $1
       ORDER BY t.created_at DESC LIMIT 100`,
      [req.user.id]
    );
    res.json({ trades: rows });
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch trade history' });
  }
});

router.get('/stats', readLimiter, async (req, res) => {
  try {
    const cacheStrategy = require('../services/cacheStrategy');
    const stats = await cacheStrategy.getOrSet(
      cacheStrategy.KEYS.marketStats(),
      async () => {
        const [volume, count, avgPrice, fees, chainStats] = await Promise.all([
          query(`SELECT COALESCE(SUM(subtotal_inr),0) AS total FROM trades WHERE status='completed'`),
          query(`SELECT COUNT(*) FROM trades WHERE status='completed'`),
          query(`SELECT COALESCE(AVG(price_per_credit_inr),0) AS avg FROM trades WHERE status='completed' AND created_at > NOW()-INTERVAL '30 days'`),
          query(`SELECT COALESCE(SUM(total_fee_inr),0) AS total, COALESCE(SUM(gst_inr),0) AS gst FROM trades WHERE status='completed'`),
          query(`SELECT COUNT(*) AS on_chain FROM trades WHERE chain_status='confirmed'`),
        ]);
        const ethRate = await getLiveETHRate();
        return {
          totalVolumeINR:    parseFloat(volume.rows[0].total),
          totalTrades:       parseInt(count.rows[0].count),
          avgPriceINR:       parseFloat(avgPrice.rows[0].avg),
          totalPlatformFees: parseFloat(fees.rows[0].total),
          totalGSTCollected: parseFloat(fees.rows[0].gst),
          tradesOnChain:     parseInt(chainStats.rows[0].on_chain),
          ethRate,
        };
      },
      30 // TTL 30 seconds
    );
    // Cache-Control: public, max-age=30, stale-while-revalidate=300
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=300');
    const etag = require('crypto').createHash('sha256').update(JSON.stringify(stats)).digest('hex').slice(0, 16);
    res.set('ETag', etag);
    res.json(stats);
  } catch {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

router.get('/my-fees', authenticate, readLimiter, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT
         SUM(CASE WHEN buyer_id=$1 THEN buyer_fee_inr ELSE 0 END)  AS total_paid_as_buyer,
         SUM(CASE WHEN seller_id=$1 THEN seller_fee_inr ELSE 0 END) AS total_paid_as_seller,
         COUNT(*) AS total_trades
       FROM trades WHERE (buyer_id=$1 OR seller_id=$1) AND status='completed'`,
      [req.user.id]
    );
    res.json({
      feesPaidAsBuyer:  parseFloat(rows[0].total_paid_as_buyer  || 0),
      feesPaidAsSeller: parseFloat(rows[0].total_paid_as_seller || 0),
      totalTrades:      parseInt(rows[0].total_trades || 0),
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch fees' });
  }
});

const creditSellerFromChain = async ({ txHash, sellerId, sellerGetsINR, tradeId }) => {
  try {
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE trades SET seller_inr_credited=true, inr_settlement_at=NOW(),
                           chain_status='confirmed'
         WHERE id=$1 AND seller_inr_credited=false`, [tradeId]
      );
      await client.query(
        `UPDATE users SET inr_balance=inr_balance+$1, updated_at=NOW() WHERE id=$2`,
        [sellerGetsINR, sellerId]
      );
      await client.query(
        `INSERT INTO wallet_transactions (user_id,type,method,amount,status,notes,trade_id,trade_type)
         VALUES ($1,'credit','eth',$2,'success',$3,$4,'sell_credit')`,
        [sellerId, sellerGetsINR, `ETH sale confirmed | txHash: ${txHash}`, tradeId]
      );
      await client.query(
        `UPDATE pending_seller_credits SET status='settled', settled_at=NOW() WHERE trade_id=$1`,
        [tradeId]
      ).catch(() => {});
    });
    req.log.info(`[trades] Seller ${sellerId} credited Rs.${sellerGetsINR} for ETH trade ${tradeId}`);
  } catch (e) {
    req.log.error('[creditSellerFromChain]', e.message, { txHash, tradeId });
  }
};

router.post('/deduct', authenticate, requireKYC, (req, res) => {
  res.status(410).json({
    error: 'Deprecated. INR deduction is atomic inside /api/trades/record.',
    deprecated: true,
  });
});

module.exports = router;
module.exports.getLiveETHRate        = getLiveETHRate;
module.exports.creditSellerFromChain = creditSellerFromChain;