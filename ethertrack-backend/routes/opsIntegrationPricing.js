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
// - Each tier has: annual_price_paise (base), buyer_fee_bps, seller_fee_bps
// - Free: ₹0 base, buyer: 200bps (2%), seller: 0bps
// - Starter: base price + buyer: 100bps (1%), seller: 100bps (1%)
// - Growth: base price + buyer: 75bps (0.75%), seller: 75bps (0.75%)
// - Corporate: base price + buyer: 50bps (0.5%), seller: 50bps (0.5%)

const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireServiceToken, requireServiceTokenFor } = require('../middleware/serviceAuth');
const { setPrice, listPrices } = require('../services/pricing');

const pricingOpsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests — slow down' },
});

router.use(pricingOpsLimiter);

// GET uses read token (OPS_SYNC_SERVICE_TOKEN), PATCH uses write token (PLATFORM_SYNC_PRICING_WRITE_TOKEN)
router.get('/', requireServiceToken, async (req, res) => {
  console.log(`[ops-integration-pricing] ${req.method} ${req.originalUrl} — service call authorized (read)`);
  try {
    const prices = await listPrices();
    res.json({ prices });
  } catch (e) {
    console.error('[ops-integration-pricing:list]', e.message);
    res.status(500).json({ error: 'Failed to fetch prices' });
  }
});

router.use(requireServiceTokenFor('PLATFORM_SYNC_PRICING_WRITE_TOKEN'));

router.use((req, res, next) => {
  console.log(`[ops-integration-pricing] ${req.method} ${req.originalUrl} — service call authorized (write)`);
  next();
});

const VALID_PLANS  = ['free', 'starter', 'growth', 'corporate'];
const VALID_CYCLES = ['annual']; // ALL tiers annual only

// PATCH /api/ops-integration-pricing/:plan/:cycle
// body: { priceINR, buyerFeeBps, sellerFeeBps, updatedBy }
router.patch('/:plan/:cycle', async (req, res) => {
  const { plan, cycle } = req.params;
  const { priceINR, buyerFeeBps, sellerFeeBps, updatedBy } = req.body;

  if (!VALID_PLANS.includes(plan))
    return res.status(400).json({ error: "plan must be 'free', 'starter', 'growth', or 'corporate'" });

  if (!VALID_CYCLES.includes(cycle))
    return res.status(400).json({ error: "cycle must be 'annual' — all tiers are annual only" });

  if (priceINR == null || isNaN(priceINR) || Number(priceINR) < 0)
    return res.status(400).json({ error: 'priceINR must be a non-negative number' });

  if (buyerFeeBps != null && (isNaN(buyerFeeBps) || Number(buyerFeeBps) < 0 || Number(buyerFeeBps) > 10000))
    return res.status(400).json({ error: 'buyerFeeBps must be between 0 and 10000 (0% to 100%)' });

  if (sellerFeeBps != null && (isNaN(sellerFeeBps) || Number(sellerFeeBps) < 0 || Number(sellerFeeBps) > 10000))
    return res.status(400).json({ error: 'sellerFeeBps must be between 0 and 10000 (0% to 100%)' });

  try {
    const pricePaise = Math.round(Number(priceINR) * 100);
    await setPrice(plan, cycle, pricePaise, { 
      buyerFeeBps: buyerFeeBps != null ? Number(buyerFeeBps) : null, 
      sellerFeeBps: sellerFeeBps != null ? Number(sellerFeeBps) : null, 
      updatedBy: updatedBy || null, 
      updatedFrom: 'erp' 
    });
    res.json({ 
      ok: true, 
      plan, 
      cycle, 
      priceINR: Number(priceINR), 
      buyerFeeBps: buyerFeeBps != null ? Number(buyerFeeBps) : undefined,
      sellerFeeBps: sellerFeeBps != null ? Number(sellerFeeBps) : undefined
    });
  } catch (e) {
    console.error('[ops-integration-pricing:patch]', e.message);
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;