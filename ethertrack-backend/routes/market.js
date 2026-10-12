// routes/market.js — Public market listings (v6)
// ─────────────────────────────────────────────────────────────────────────
// FIXES ON TOP OF v5:
//
// [M12] Unified listings — now returns BOTH ledger (pooled custody) AND
//       wallet-based (self-custody) listings in a single feed. Previously
//       only ledger listings were returned, hiding wallet-based inventory.
//       Frontend can distinguish via `listingType: 'ledger' | 'wallet'`.
//       Wallet listings include `seller` address for on-chain verification.
// [M13] Standardized response shape — both listing types now share the
//       same field names (pricePerUnitINR, amount, tokenId, etc.) so
//       frontend doesn't need type-specific rendering logic.
// [M14] Proper ETH/INR conversion — uses live rate from rateService
//       with cached fallback, consistent across all listings.
// [M15] Enhanced stats — now includes both listing types in counts.
// ─────────────────────────────────────────────────────────────────────────
'use strict';

const router     = require('express').Router();
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { safeQuery: query } = require('../db/pool');
const { getMarketStats, getMarketListings } = require('../services/cacheStrategy');
const { getLiveETHRate, cacheAge } = require('../services/rateService');

const FALLBACK_ETH_INR = 280_000;

// ── Rate limiter — IPv6-safe ─────────────────────────────────────────
const publicLimiter = rateLimit({
  windowMs:        60 * 1000,
  max:             120,
  standardHeaders: true,
  legacyHeaders:   false,
  keyGenerator:    (req) => ipKeyGenerator(req),
  handler:         (req, res) =>
    res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }),
});

router.use(publicLimiter);

// ── Public cache headers ──────────────────────────────────────────
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
  next();
});

// ── ORDER BY allowlist ───────────────────────────────────────────
const SORT_ALLOW = {
  priceAsc:  'cb.price_per_credit_inr ASC',
  priceDesc: 'cb.price_per_credit_inr DESC',
  amount:    'LEAST(cb.available_credits, cb.listed_quantity) DESC',
  vintage:   'cb.vintage_year DESC',
  name:      'cb.project_name ASC',
  recent:    'cb.updated_at DESC',
};

// ── Enum allowlists ──────────────────────────────────────────
const STANDARD_ALLOW  = new Set(['VCS', 'GS', 'CDM', 'ACR', 'ALL']);
const PROJ_TYPE_ALLOW = new Set(['Renewable', 'Forestry', 'Industrial', 'Social', 'ALL']);

// ── GET /api/market/listings ──────────────────────────────────────
router.get('/listings', async (req, res) => {
  try {
    const { standard, projectType, sortBy } = req.query;
    
    // Get live ETH/INR rate for price conversion
    const ethInr = await getLiveETHRate().catch(() => FALLBACK_ETH_INR);
    
    const listings = await getUnifiedMarketListings({ standard, projectType, sortBy, ethInr });
    
    res.json({ listings, count: listings.length, ethInr });
  } catch (e) {
    console.error('[market/listings]', e);
    res.status(500).json({ error: 'Failed to fetch listings', listings: [], count: 0 });
  }
});

// ── GET /api/market/stats ─────────────────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const stats = await getUnifiedMarketStats();
    res.setHeader('X-Cache', 'HIT');
    res.json(stats);
  } catch (e) {
    console.error('[market/stats]', e);
    res.status(500).json({ error: 'Failed to fetch market stats' });
  }
});

// ── GET /api/market/buy-orders ────────────────────────────────────
router.get('/buy-orders', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT
         bo.id                                     AS "orderId",
         bo.token_id                               AS "tokenId",
         bo.amount,
         bo.remaining,
         bo.limit_price                            AS "limitPrice",
         bo.status,
         EXTRACT(EPOCH FROM bo.expires_at)::bigint AS "expiresAt",
         bo.eth_escrowed                           AS "ethEscrowed",
         u.wallet_address                          AS buyer
       FROM buy_orders bo
       JOIN users u ON u.id = bo.buyer_id
       WHERE bo.status IN (0, 2)
         AND (bo.expires_at IS NULL OR bo.expires_at > NOW())
       ORDER BY bo.limit_price DESC
       LIMIT 200`
    );
    res.json({ orders: rows });
  } catch (e) {
    console.error('[market/buy-orders]', e);
    res.status(500).json({ error: 'Failed to fetch buy orders', orders: [] });
  }
});

// ── GET /api/market/trade-history ────────────────────────────────
router.get('/trade-history', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT
         t.id,
         t.token_id             AS "tokenId",
         t.quantity             AS amount,
         t.price_per_credit_inr AS "priceINR",
         t.total_eth            AS "totalEth",
         t.payment_mode         AS "paymentMode",
         t.tx_hash              AS "txHash",
         t.created_at           AS time,
         cb.project_name        AS "projectName"
       FROM trades t
       LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       WHERE t.status = 'completed'
       ORDER BY t.created_at DESC
       LIMIT 100`
    );
    res.json({ trades: rows });
  } catch (e) {
    console.error('[market/trade-history]', e);
    res.status(500).json({ error: 'Failed to fetch trade history', trades: [] });
  }
});

// ── GET /api/market/eth-inr ───────────────────────────────────────
router.get('/eth-inr', async (req, res) => {
  try {
    const rate = await getLiveETHRate();
    res.json({ inr: rate, cachedAt: new Date(Date.now() - cacheAge()).toISOString() });
  } catch (e) {
    console.error('[market/eth-inr]', e.message);
    res.json({ inr: FALLBACK_ETH_INR, cachedAt: null, fallback: true });
  }
});

module.exports = router;

// ──────────────────────────────────────────────────────────────────────
// UNIFIED MARKET LISTINGS — Ledger + Wallet
// ──────────────────────────────────────────────────────────────────────
async function getUnifiedMarketListings({ standard, projectType, sortBy, ethInr }) {
  const { safeQuery: query } = require('../db/pool');
  
  // ─── Ledger-based (pooled custody) listings ───
  const ledgerParams = [];
  let whereExtra = '';
  if (standard && standard !== 'ALL') {
    ledgerParams.push(standard);
    whereExtra += ` AND cb.standard = $${ledgerParams.length}`;
  }
  if (projectType && projectType !== 'ALL') {
    ledgerParams.push(projectType);
    whereExtra += ` AND cb.project_type = $${ledgerParams.length}`;
  }
  const sortMap = {
    priceAsc:  'cb.price_per_credit_inr ASC',
    priceDesc: 'cb.price_per_credit_inr DESC',
    amount:    'LEAST(cb.available_credits, cb.listed_quantity) DESC',
    vintage:   'cb.vintage_year DESC',
    name:      'cb.project_name ASC',
    recent:    'll.created_at DESC',
  };
  const orderClause = sortMap[sortBy] || 'cb.price_per_credit_inr ASC';

  const ledgerQuery = `
    SELECT
      ll.id AS listing_id,
      cb.project_name AS "projectName",
      cb.project_location AS "projectLocation",
      cb.country,
      cb.standard,
      cb.project_type AS "projectType",
      cb.developer,
      cb.vintage_year AS "vintageYear",
      cb.registry_serial AS "serialNumber",
      LEAST(ll.amount_remaining, ll.listed_quantity) AS amount,
      ll.price_per_credit_inr AS "pricePerUnitINR",
      ll.price_per_credit_inr / $1 AS "pricePerUnitETH",
      cb.token_id AS "tokenId",
      EXTRACT(EPOCH FROM ll.expires_at)::bigint AS "expiresAt",
      u.wallet_address AS seller,
      ll.created_at AS "updatedAt",
      'ledger' AS "listingType",
      ll.id AS "listingId",
      cb.token_id AS "tokenId"
    FROM ledger_listings ll
    JOIN carbon_batches cb ON cb.token_id = ll.token_id
    JOIN users u ON u.id = ll.seller_id
    WHERE ll.active = TRUE
      AND cb.admin_status = 'approved'
      AND ll.amount_remaining > 0
      AND (ll.expires_at IS NULL OR ll.expires_at > NOW())
      ${whereExtra}
    ORDER BY ${orderClause}
    LIMIT 200`;
  
  // ─── Wallet-based (self-custody) listings ───
  const walletQuery = `
    SELECT
      ml.id AS listing_id,
      cb.project_name AS "projectName",
      cb.project_location AS "projectLocation",
      cb.country,
      cb.standard,
      cb.project_type AS "projectType",
      cb.developer,
      cb.vintage_year AS "vintageYear",
      cb.registry_serial AS "serialNumber",
      LEAST(ml.amount_remaining, ml.listed_quantity) AS amount,
      ml.price_per_credit_inr AS "pricePerUnitINR",
      ml.price_per_credit_inr / $1 AS "pricePerUnitETH",
      cb.token_id AS "tokenId",
      EXTRACT(EPOCH FROM ml.expires_at)::bigint AS "expiresAt",
      u.wallet_address AS seller,
      ml.created_at AS "updatedAt",
      'wallet' AS "listingType",
      ml.id AS "listingId",
      cb.token_id AS "tokenId"
    FROM market_listings ml
    JOIN carbon_batches cb ON cb.token_id = ml.token_id
    JOIN users u ON u.id = ml.seller_id
    WHERE ml.active = TRUE
      AND cb.admin_status = 'approved'
      AND ml.amount_remaining > 0
      AND (ml.expires_at IS NULL OR ml.expires_at > NOW())
      ${whereExtra}
    ORDER BY ${orderClause}
    LIMIT 200`;

  const params = [ethInr, ...ledgerParams];
  
  const [ledgerResult, walletResult] = await Promise.all([
    query(ledgerQuery, params),
    query(walletQuery, params),
  ]);

  // Combine and sort
  const allListings = [
    ...ledgerResult.rows.map(r => ({ ...r, adjPrice: r.pricePerUnitINR ? r.pricePerUnitINR / ethInr : 0 })),
    ...walletResult.rows.map(r => ({ ...r, adjPrice: r.pricePerUnitINR ? r.pricePerUnitINR / ethInr : 0 })),
  ];

  // Apply final sorting in JS since we combined two sources
  const sortFn = {
    priceAsc:  (a, b) => a.pricePerUnitINR - b.pricePerUnitINR,
    priceDesc: (a, b) => b.pricePerUnitINR - a.pricePerUnitINR,
    amount:    (a, b) => b.amount - a.amount,
    vintage:   (a, b) => b.vintageYear - a.vintageYear,
    name:      (a, b) => a.projectName.localeCompare(b.projectName),
    recent:    (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt),
  };
  
  allListings.sort(sortFn[sortBy] || sortFn.priceAsc);
  
  return allListings.slice(0, 200);
}

// ──────────────────────────────────────────────────────────────────────
// UNIFIED MARKET STATS — Ledger + Wallet
// ──────────────────────────────────────────────────────────────────────
async function getUnifiedMarketStats() {
  const { safeQuery: query } = require('../db/pool');
  
  const [volume, count, listings, retired, walletListings] = await Promise.all([
    query(`SELECT COALESCE(SUM(subtotal_inr), 0) AS total FROM trades WHERE status = 'completed'`),
    query(`SELECT COUNT(*) FROM trades WHERE status = 'completed'`),
    query(`SELECT COUNT(*) FROM ledger_listings WHERE active = TRUE AND amount_remaining > 0 AND (expires_at IS NULL OR expires_at > NOW())`),
    query(`SELECT COALESCE(SUM(retired_credits), 0) AS total FROM carbon_batches`),
    query(`SELECT COUNT(*) FROM market_listings WHERE active = TRUE AND amount_remaining > 0 AND (expires_at IS NULL OR expires_at > NOW())`),
  ]);
  
  return {
    totalVolumeINR: parseFloat(volume.rows[0].total),
    totalTrades: parseInt(count.rows[0].count, 10),
    activeListings: parseInt(listings.rows[0].count, 10) + parseInt(walletListings.rows[0].count, 10),
    ledgerListings: parseInt(listings.rows[0].count, 10),
    walletListings: parseInt(walletListings.rows[0].count, 10),
    totalRetired: parseInt(retired.rows[0].total, 10),
  };
}