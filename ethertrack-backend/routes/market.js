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
// UNIFIED MARKET LISTINGS — Both Ledger (pooled custody) and On-Chain
// ──────────────────────────────────────────────────────────────────────
async function getUnifiedMarketListings({ standard, projectType, sortBy, ethInr }) {
  const { safeQuery: query } = require('../db/pool');
  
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
    priceAsc:  'price_per_unit_inr ASC',
    priceDesc: 'price_per_unit_inr DESC',
    amount:    'amount_remaining DESC',
    vintage:   'vintage_year DESC',
    name:      'project_name ASC',
    recent:    'created_at DESC',
  };
  const orderClause = sortMap[sortBy] || 'price_per_unit_inr ASC';

  // Query for ledger (pooled custody) listings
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
      ll.amount_remaining AS amount,
      ll.price_per_credit_inr AS "pricePerUnitINR",
      ll.price_per_credit_inr / $1 AS "pricePerUnitETH",
      cb.token_id AS "tokenId",
      EXTRACT(EPOCH FROM ll.expires_at)::bigint AS "expiresAt",
      u.wallet_address AS seller,
      ll.created_at AS "updatedAt",
      'ledger' AS "listingType",
      ll.id AS "listingId",
      cb.token_id AS "tokenId",
      ll.price_per_credit_inr AS price_per_unit_inr,
      ll.amount_remaining AS amount_remaining,
      cb.vintage_year AS vintage_year,
      cb.project_name,
      ll.created_at
    FROM ledger_listings ll
    JOIN carbon_batches cb ON cb.token_id = ll.token_id
    JOIN users u ON u.id = ll.seller_id
    WHERE ll.active = TRUE
      AND cb.admin_status = 'approved'
      AND ll.amount_remaining > 0
      AND (ll.expires_at IS NULL OR ll.expires_at > NOW())
      ${whereExtra}`;

  // Query for on-chain (wallet-based) listings via Marketplace.sol
  // These are batches that have been listed on-chain with listing_id_onchain
  const onChainParams = [...ledgerParams];
  let onChainWhereExtra = whereExtra.replace(/cb\./g, 'cb.');
  const onChainQuery = `
    SELECT
      cb.id AS listing_id,
      cb.project_name AS "projectName",
      cb.project_location AS "projectLocation",
      cb.country,
      cb.standard,
      cb.project_type AS "projectType",
      cb.developer,
      cb.vintage_year AS "vintageYear",
      cb.registry_serial AS "serialNumber",
      cb.listed_quantity AS amount,
      cb.price_per_credit_inr AS "pricePerUnitINR",
      cb.price_per_credit_inr / $1 AS "pricePerUnitETH",
      cb.token_id AS "tokenId",
      EXTRACT(EPOCH FROM cb.updated_at + INTERVAL '30 days')::bigint AS "expiresAt",
      u.wallet_address AS seller,
      cb.updated_at AS "updatedAt",
      'onchain' AS "listingType",
      cb.listing_id_onchain AS "listingId",
      cb.token_id AS "tokenId",
      cb.price_per_credit_inr AS price_per_unit_inr,
      cb.listed_quantity AS amount_remaining,
      cb.vintage_year AS vintage_year,
      cb.project_name,
      cb.updated_at AS created_at
    FROM carbon_batches cb
    JOIN users u ON u.id = cb.developer_id
    WHERE cb.listing_id_onchain IS NOT NULL
      AND cb.admin_status = 'approved'
      AND cb.listed_quantity > 0
      ${onChainWhereExtra}`;

  const params = [ethInr, ...ledgerParams];
  
  const [ledgerResult, onChainResult] = await Promise.all([
    query(ledgerQuery + ` ORDER BY ${orderClause} LIMIT 200`, params),
    query(onChainQuery + ` ORDER BY ${orderClause} LIMIT 200`, [ethInr, ...onChainParams])
  ]);

  const allListings = [
    ...ledgerResult.rows.map(r => ({ 
      ...r, 
      adjPrice: r.pricePerUnitINR ? r.pricePerUnitINR / ethInr : 0 
    })),
    ...onChainResult.rows.map(r => ({ 
      ...r, 
      adjPrice: r.pricePerUnitINR ? r.pricePerUnitINR / ethInr : 0 
    }))
  ];
  
  // Sort combined results
  allListings.sort((a, b) => {
    if (sortBy === 'priceAsc') return a.pricePerUnitINR - b.pricePerUnitINR;
    if (sortBy === 'priceDesc') return b.pricePerUnitINR - a.pricePerUnitINR;
    if (sortBy === 'amount') return b.amount - a.amount;
    if (sortBy === 'vintage') return b.vintageYear - a.vintageYear;
    if (sortBy === 'name') return a.projectName.localeCompare(b.projectName);
    if (sortBy === 'recent') return new Date(b.updatedAt) - new Date(a.updatedAt);
    return a.pricePerUnitINR - b.pricePerUnitINR;
  });
  
  return allListings.slice(0, 200);
}

// ──────────────────────────────────────────────────────────────────────
// MARKET STATS — Both Ledger and On-Chain
// ──────────────────────────────────────────────────────────────────────
async function getUnifiedMarketStats() {
  const { safeQuery: query } = require('../db/pool');
  
  const [volume, count, ledgerListings, onChainListings, retired] = await Promise.all([
    query(`SELECT COALESCE(SUM(subtotal_inr), 0) AS total FROM trades WHERE status = 'completed'`),
    query(`SELECT COUNT(*) FROM trades WHERE status = 'completed'`),
    query(`SELECT COUNT(*) FROM ledger_listings WHERE active = TRUE AND amount_remaining > 0 AND (expires_at IS NULL OR expires_at > NOW())`),
    query(`SELECT COUNT(*) FROM carbon_batches WHERE listing_id_onchain IS NOT NULL AND admin_status = 'approved' AND listed_quantity > 0`),
    query(`SELECT COALESCE(SUM(retired_credits), 0) AS total FROM carbon_batches`),
  ]);
  
  const ledgerCount = parseInt(ledgerListings.rows[0].count, 10);
  const onChainCount = parseInt(onChainListings.rows[0].count, 10);
  
  return {
    totalVolumeINR: parseFloat(volume.rows[0].total),
    totalTrades: parseInt(count.rows[0].count, 10),
    activeListings: ledgerCount + onChainCount,
    ledgerListings: ledgerCount,
    walletListings: onChainCount,
    totalRetired: parseInt(retired.rows[0].total, 10),
  };
}