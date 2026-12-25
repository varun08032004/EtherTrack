'use strict';
/**
 * routes/marketplace-orders.js — Marketplace Orders & Order Book
 * 
 * Implements:
 * - Limit order placement
 * - Market order placement
 * - Order cancellation
 * - Order book depth
 * - Market depth
 * - User order history
 * - Trade history
 */

const router = require('express').Router();
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { safeQuery: query, withTransaction } = require('../db/pool');
const { authenticate, requireKYC } = require('../middleware/auth');
const { OrderBookService } = require('../src/services/marketplace/orderBookService');
const { inventoryService } = require('../src/services/inventory/InventoryService');
const { SettlementEngine } = require('../src/services/settlement/SettlementEngine');
const { TradeService } = require('../src/services/trade/TradeService');
const { ListingService } = require('../src/services/listing/ListingService');
const crypto = require('crypto');

const logger = require('../services/logger');

// Request logger middleware with correlation ID
router.use((req, _res, next) => {
  req.log = logger.child({
    requestId: req.requestId,
    userId: req.user?.id,
    path: req.path,
    method: req.method,
  });
  next();
});

// Rate limiters
const orderLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.user?.id ?? ipKeyGenerator(req),
  handler: (req, res) =>
    res.status(429).json({ error: 'Too many order attempts. Please wait.' }),
});

const readLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.user?.id ?? ipKeyGenerator(req),
});

// ──────────────────────────────────────────────────────────────────────────────
// POST /api/marketplace/orders/limit — Place a limit order
// ──────────────────────────────────────────────────────────────────────────────
router.post('/orders/limit', authenticate, requireKYC, orderLimiter, async (req, res) => {
  const { listing_id, side, quantity, price_per_credit_inr, currency = 'INR', idempotency_key } = req.body;

  if (!listing_id || !side || !quantity || !price_per_credit_inr) {
    return res.status(400).json({ error: 'listing_id, side, quantity, price_per_credit_inr required' });
  }

  if (!['BUY', 'SELL'].includes(side)) {
    return res.status(400).json({ error: 'side must be BUY or SELL' });
  }

  const qty = parseInt(quantity);
  const price = parseFloat(price_per_credit_inr);

  if (!qty || qty <= 0) return res.status(400).json({ error: 'Invalid quantity' });
  if (!price || price <= 0) return res.status(400).json({ error: 'Invalid price' });

  // Generate idempotency key if not provided
  const idemKey = idempotency_key || `limit:${req.user.id}:${listing_id}:${qty}:${price}:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;

  try {
    const result = await OrderBookService.placeLimitOrder({
      listing_id,
      buyer_id: req.user.id,
      side,
      quantity: qty,
      price_per_credit_inr: price,
      currency,
      idempotency_key: idemKey,
    });

    req.log.info({ listing_id, side, qty, price, result }, '[marketplace-orders] Limit order placed');

    return res.json({
      success: true,
      orderId: result.order_id,
      filledQuantity: result.filled_quantity,
      state: result.state,
    });
  } catch (e) {
    req.log.error('[marketplace-orders/limit]', e.message);
    return res.status(e.statusCode || 400).json({ error: e.message || 'Failed to place limit order' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// POST /api/marketplace/orders/market — Place a market order
// ──────────────────────────────────────────────────────────────────────────────
router.post('/orders/market', authenticate, requireKYC, orderLimiter, async (req, res) => {
  const { listing_id, side, quantity, currency = 'INR', idempotency_key } = req.body;

  if (!listing_id || !side || !quantity) {
    return res.status(400).json({ error: 'listing_id, side, quantity required' });
  }

  if (!['BUY', 'SELL'].includes(side)) {
    return res.status(400).json({ error: 'side must be BUY or SELL' });
  }

  const qty = parseInt(quantity);
  if (!qty || qty <= 0) return res.status(400).json({ error: 'Invalid quantity' });

  const idemKey = idempotency_key || `market:${req.user.id}:${listing_id}:${qty}:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;

  try {
    const result = await OrderBookService.placeMarketOrder({
      listing_id,
      buyer_id: req.user.id,
      side,
      quantity: qty,
      currency,
      idempotency_key: idemKey,
    });

    req.log.info({ listing_id, side, qty, result }, '[marketplace-orders] Market order placed');

    return res.json({
      success: true,
      orderId: result.order_id,
      filledQuantity: result.filled_quantity,
      state: result.state,
    });
  } catch (e) {
    req.log.error('[marketplace-orders/market]', e.message);
    return res.status(e.statusCode || 400).json({ error: e.message || 'Failed to place market order' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// POST /api/marketplace/orders/:orderId/cancel — Cancel an order
// ──────────────────────────────────────────────────────────────────────────────
router.post('/orders/:orderId/cancel', authenticate, requireKYC, orderLimiter, async (req, res) => {
  const { orderId } = req.params;

  if (!orderId) {
    return res.status(400).json({ error: 'orderId required' });
  }

  try {
    await OrderBookService.cancelOrder(orderId, req.user.id);

    req.log.info({ orderId }, '[marketplace-orders] Order cancelled');

    return res.json({ success: true, message: 'Order cancelled' });
  } catch (e) {
    req.log.error('[marketplace-orders/cancel]', e.message);
    return res.status(e.statusCode || 400).json({ error: e.message || 'Failed to cancel order' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/marketplace/orders — Get user's orders
// ──────────────────────────────────────────────────────────────────────────────
router.get('/orders', authenticate, readLimiter, async (req, res) => {
  const { state, limit = 50 } = req.query;

  try {
    const orders = await OrderBookService.getUserOrders(req.user.id, state, parseInt(limit));
    res.json({ orders });
  } catch (e) {
    req.log.error('[marketplace-orders/get]', e.message);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/marketplace/order-book/:listingId — Get order book for a listing
// ──────────────────────────────────────────────────────────────────────────────
router.get('/order-book/:listingId', readLimiter, async (req, res) => {
  const { listingId } = req.params;
  const { depth = 10 } = req.query;

  if (!listingId) {
    return res.status(400).json({ error: 'listingId required' });
  }

  try {
    const orderBook = await OrderBookService.getOrderBook(listingId, parseInt(depth));
    res.json({ listingId, ...orderBook });
  } catch (e) {
    req.log.error('[marketplace-orders/order-book]', e.message);
    res.status(500).json({ error: 'Failed to fetch order book' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/marketplace/market-depth/:listingId — Get market depth for a listing
// ──────────────────────────────────────────────────────────────────────────────
router.get('/market-depth/:listingId', readLimiter, async (req, res) => {
  const { listingId } = req.params;

  if (!listingId) {
    return res.status(400).json({ error: 'listingId required' });
  }

  try {
    const marketDepth = await OrderBookService.getMarketDepth(listingId);
    res.json({ listingId, ...marketDepth });
  } catch (e) {
    req.log.error('[marketplace-orders/market-depth]', e.message);
    res.status(500).json({ error: 'Failed to fetch market depth' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/marketplace/trades/history — Get trade history
// ──────────────────────────────────────────────────────────────────────────────
router.get('/trades/history', authenticate, readLimiter, async (req, res) => {
  const { limit = 50, offset = 0 } = req.query;

  try {
    const { rows } = await query(
      `SELECT t.*, cb.project_name, cb.standard, cb.registry_serial
       FROM trades t
       LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       WHERE t.buyer_id = $1 OR t.seller_id = $1
       ORDER BY t.created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.id, parseInt(limit), parseInt(offset)]
    );

    res.json({ trades: rows });
  } catch (e) {
    req.log.error('[marketplace-orders/trades/history]', e.message);
    res.status(500).json({ error: 'Failed to fetch trade history' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/marketplace/trades/:tradeId — Get trade details
// ──────────────────────────────────────────────────────────────────────────────
router.get('/trades/:tradeId', authenticate, readLimiter, async (req, res) => {
  const { tradeId } = req.params;

  if (!tradeId) {
    return res.status(400).json({ error: 'tradeId required' });
  }

  try {
    const { rows } = await query(
      `SELECT t.*, 
              cb.project_name, cb.standard, cb.registry_serial, cb.project_type, cb.project_location, cb.vintage_year,
              u1.email as buyer_email, u1.full_name as buyer_name,
              u2.email as seller_email, u2.full_name as seller_name
       FROM trades t
       LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       LEFT JOIN users u1 ON u1.id = t.buyer_id
       LEFT JOIN users u2 ON u2.id = t.seller_id
       WHERE t.trade_id = $1`,
      [tradeId]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Trade not found' });
    }

    const trade = rows[0];

    // Check authorization - only buyer, seller, or admin can view
    if (trade.buyer_id !== req.user.id && trade.seller_id !== req.user.id) {
      const { rows: userRows } = await query('SELECT role FROM users WHERE id = $1', [req.user.id]);
      if (!userRows.length || userRows[0].role !== 'admin') {
        return res.status(403).json({ error: 'Not authorized to view this trade' });
      }
    }

    res.json({ trade });
  } catch (e) {
    req.log.error('[marketplace-orders/trade]', e.message);
    res.status(500).json({ error: 'Failed to fetch trade details' });
  }
});

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/marketplace/stats — Get marketplace statistics
// ──────────────────────────────────────────────────────────────────────────────
router.get('/stats', readLimiter, async (req, res) => {
  try {
    const [volume, count, avgPrice, fees, listings, volume24h, trades24h] = await Promise.all([
      query(`SELECT COALESCE(SUM(subtotal_inr), 0) AS total FROM trades WHERE status = 'completed'`),
      query(`SELECT COUNT(*) AS count FROM trades WHERE status = 'completed'`),
      query(`SELECT COALESCE(AVG(price_per_credit_inr), 0) AS avg FROM trades WHERE status = 'completed' AND created_at > NOW() - INTERVAL '30 days'`),
      query(`SELECT COALESCE(SUM(total_fee_inr), 0) AS total, COALESCE(SUM(gst_inr), 0) AS gst FROM trades WHERE status = 'completed'`),
      query(`SELECT COUNT(*) FROM marketplace_listings WHERE state = 'ACTIVE'`),
      query(`SELECT COALESCE(SUM(quantity), 0) FROM trades WHERE status = 'completed' AND created_at > NOW() - INTERVAL '24 hours'`),
      query(`SELECT COUNT(*) FROM trades WHERE status = 'completed' AND created_at > NOW() - INTERVAL '24 hours'`),
    ]);

    const ethRate = await (async () => {
      try {
        const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=inr');
        const data = await res.json();
        return data?.ethereum?.inr || 280000;
      } catch {
        return 280000;
      }
    })();

    res.json({
      totalVolumeINR: parseFloat(volume.rows[0].total),
      totalTrades: parseInt(count.rows[0].count),
      avgPriceINR: parseFloat(avgPrice.rows[0].avg),
      totalPlatformFees: parseFloat(fees.rows[0].total),
      totalGSTCollected: parseFloat(fees.rows[0].gst),
      activeListings: parseInt(listings.rows[0].count),
      volume24h: parseFloat(volume24h.rows[0].volume),
      trades24h: parseInt(trades24h.rows[0].count),
      ethRate,
    });
  } catch (e) {
    req.log.error('[marketplace-orders/stats]', e.message);
    res.status(500).json({ error: 'Failed to fetch marketplace stats' });
  }
});

module.exports = router;