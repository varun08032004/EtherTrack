'use strict';
// routes/opsIntegrationPricing.js
//
// WRITE surface for the ERP (etpl_ops) Product/Sales section to push
// all tier prices & platform fees — see services/pricing.js for how these override
// the hardcoded PLAN_CONFIG defaults in routes/subscription.js. Same
// isolation pattern as the other ops-integration-* write surfaces: its own
// token (PLATFORM_SYNC_PRICING_WRITE_TOKEN).
//
// NEW STRUCTURE (2026-10-12):
// - ALL 4 TIERS: Annual ONLY (no monthly)
// - Each tier has: annual_price_paise (base), platform_fee_bps (editable fee)
// - Free: ₹0 base, platform_fee_bps editable
// - Starter/Growth/Corporate: base price + platform_fee_bps from etpl_ops

const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireServiceTokenFor } = require('../middleware/serviceAuth');
const { setPrice, listPrices } = require('../services/pricing');

const pricingOpsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests — slow down' },
});

router.use(pricingOpsLimiter);
router.use(requireServiceTokenFor('PLATFORM_SYNC_PRICING_WRITE_TOKEN'));

router.use((req, res, next) => {
  console.log(`[ops-integration-pricing] ${req.method} ${req.originalUrl} — service call authorized`);
  next();
});

const VALID_PLANS  = ['free', 'starter', 'growth', 'corporate'];
const VALID_CYCLES = ['annual']; // ALL tiers annual only

// PATCH /api/ops-integration-pricing/:plan/:cycle
// body: { priceINR, platformFeeBps, updatedBy }
router.patch('/:plan/:cycle', async (req, res) => {
  const { plan, cycle } = req.params;
  const { priceINR, platformFeeBps, updatedBy } = req.body;

  if (!VALID_PLANS.includes(plan))
    return res.status(400).json({ error: "plan must be 'free', 'starter', 'growth', or 'corporate'" });

  if (!VALID_CYCLES.includes(cycle))
    return res.status(400).json({ error: "cycle must be 'annual' — all tiers are annual only" });

  if (priceINR == null || isNaN(priceINR) || Number(priceINR) < 0)
    return res.status(400).json({ error: 'priceINR must be a non-negative number' });

  if (platformFeeBps != null && (isNaN(platformFeeBps) || Number(platformFeeBps) < 0 || Number(platformFeeBps) > 10000))
    return res.status(400).json({ error: 'platformFeeBps must be between 0 and 10000 (0% to 100%)' });

  try {
    const pricePaise = Math.round(Number(priceINR) * 100);
    await setPrice(plan, cycle, pricePaise, { platformFeeBps: platformFeeBps != null ? Number(platformFeeBps) : null, updatedBy: updatedBy || null, updatedFrom: 'erp' });
    res.json({ ok: true, plan, cycle, priceINR: Number(priceINR), platformFeeBps: platformFeeBps != null ? Number(platformFeeBps) : undefined });
  } catch (e) {
    console.error('[ops-integration-pricing:patch]', e.message);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/ops-integration-pricing — current overrides
router.get('/', async (req, res) => {
  try {
    const prices = await listPrices();
    res.json({ prices });
  } catch (e) {
    console.error('[ops-integration-pricing:list]', e.message);
    res.status(500).json({ error: 'Failed to fetch prices' });
  }
});

module.exports = router;