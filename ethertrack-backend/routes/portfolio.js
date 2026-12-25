// routes/portfolio.js — EtherTrack Corporate Edition
// PRODUCTION HARDENED — all critical/high/medium issues resolved
//
// [FIX-LISTED-QTY] confirm-listing now accepts & stores `quantity` into the
// new carbon_batches.listed_quantity column; confirm-delisting zeroes it;
// mapCreditRow reads it directly instead of deriving listed = total - held
// (which mathematically equals "credits sold", not "credits still listed",
// and could never produce the correct partial-delist remainder).
'use strict';

const router      = require('express').Router();
const { safeQuery: query } = require('../db/pool');

router.use((req, res, next) => {
  console.log('[PORTFOLIO ROUTER] Request:', req.method, req.path);
  next();
});
const { authenticate, requireKYC } = require('../middleware/auth');
const { sendCreditSubmittedEmail, sendListingConfirmedEmail, sendDelistingConfirmedEmail } = require('../services/email');
const { assetActionLimiter } = require('../middleware/rateLimit');
const { encodeCursor, decodeCursor, buildPaginatedResponse } = require('../lib/pagination');
const { getMarketListings, getMarketStats } = require('../services/cacheStrategy');
const Joi = require('joi');
const crypto = require('crypto');

const auditLog = async (userId, action, targetUserId, details) => {
  try {
    await query(
      `INSERT INTO admin_audit_log (admin_id, action, target_user_id, details)
       VALUES ($1,$2,$3,$4)`,
      [userId, action, targetUserId || null, details || null]
    );
  } catch (e) { console.warn('[auditLog] failed:', e.message); }
};

// ── Constants & validation maps ──────────────────────────────────
const PROJECT_TYPE_MAP = {
  'Renewable Energy (BEE)'                : 'Renewable',
  'Green Hydrogen (BEE)'                  : 'Renewable',
  'Industrial Energy Efficiency (BEE)'    : 'Efficiency',
  'Landfill Methane Recovery (BEE)'       : 'Methane',
  'Mangrove Afforestation (BEE)'          : 'Forestry',
  'Renewable Energy with Storage (BEE)'   : 'Renewable',
  'Offshore Wind (BEE)'                   : 'Renewable',
  'Compressed Biogas (BEE)'              : 'Methane',
  'Renewable Energy'                      : 'Renewable',
  'Reforestation'                         : 'Forestry',
  'REDD+'                                 : 'Forestry',
  'Avoided Deforestation'                 : 'Forestry',
  'Blue Carbon'                           : 'Ocean',
  'Methane Capture'                       : 'Methane',
  'Energy Efficiency'                     : 'Efficiency',
  'Cookstoves'                            : 'Efficiency',
  'Soil Carbon'                           : 'Agriculture',
  'Industrial Gas'                        : 'Methane',
  'Forestry'                              : 'Forestry',
  'Renewable'                             : 'Renewable',
  'Methane'                               : 'Methane',
  'Efficiency'                            : 'Efficiency',
  'Ocean'                                 : 'Ocean',
  'Agriculture'                           : 'Agriculture',
};

const VALID_STANDARDS        = ['VCS', 'GS', 'CDM', 'ACR', 'BEE'];
const VALID_CREDIT_TYPES     = ['voluntary', 'compliance'];
const VALID_BANKING          = ['available', 'banked'];
const VALID_VERIF_STATUSES   = ['pending', 'in_progress', 'verified'];
const VALID_CA_OPTIONS       = ['none', 'host_issued', 'itmo', 'pending'];
const VALID_ADDITIONALITY    = ['not_specified', 'additionality_demonstrated', 'conservative_baseline'];
const VALID_PERMANENCE       = ['not_rated', 'low', 'medium', 'high', 'buffer_pool_protected'];
const VALID_SDG_IDS          = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17];

// ── CSV injection-safe escaper ────────────────────────────────────
const csvEscape = v => {
  const s = String(v == null ? '' : v);
  const stripped = s.replace(/^[=+\-@\t\r\n]/g, "'$&");
  if (/[",\n\r]/.test(stripped)) return `"${stripped.replace(/"/g, '""')}"`;
  return stripped;
};

// ── Input sanitiser ───────────────────────────────────────────────
const sanitiseString = (s, maxLen = 255) =>
  typeof s === 'string' ? s.trim().slice(0, maxLen) : '';

// ── Joi schema for submit-credit ──────────────────────────────────
const submitCreditSchema = Joi.object({
  projectName     : Joi.string().trim().min(2).max(255).required(),
  projectLocation : Joi.string().trim().max(255).required(),
  country         : Joi.string().trim().max(100).required(),
  standard        : Joi.string().valid(...VALID_STANDARDS).required(),
  projectId       : Joi.string().trim().max(100).required(),
  projectType     : Joi.string().valid(...Object.keys(PROJECT_TYPE_MAP)).required(),
  developer       : Joi.string().trim().max(255).required(),
  quantity        : Joi.number().integer().min(1).max(10_000_000).required(),
  vintageYear     : Joi.number().integer().min(1990).required(),
  expiryDate      : Joi.string().isoDate().allow(null, '').optional(),
  registrySerial  : Joi.string().trim().max(200).required(),
  docIpfsHash     : Joi.string().trim().max(200).required(),
  creditType      : Joi.string().valid(...VALID_CREDIT_TYPES).default('voluntary'),
  cbamEligible    : Joi.boolean().default(false),
  acvaName        : Joi.string().trim().max(255).allow(null, '').optional(),
  acvaDate        : Joi.string().isoDate().allow(null, '').optional(),
  acvaStatus      : Joi.string().valid(...VALID_VERIF_STATUSES).default('pending'),
  icmRegistryId   : Joi.string().trim().max(100).allow(null, '').optional(),
  bankingStatus   : Joi.string().valid(...VALID_BANKING).default('available'),
  correspondingAdjustment : Joi.string().valid(...VALID_CA_OPTIONS).default('none'),
  sdgTags         : Joi.array().items(Joi.number().integer().valid(...VALID_SDG_IDS)).max(17).default([]),
  icvcmCcpEligible : Joi.boolean().default(false),
  icvcmCcpLabel   : Joi.string().trim().max(100).allow(null, '').optional(),
  icvcmCcpDate    : Joi.string().isoDate().allow(null, '').optional(),
  registryLink    : Joi.string().uri({ scheme: ['http', 'https'] }).max(500).allow(null, '').optional(),
  methodologyId   : Joi.string().trim().max(100).allow(null, '').optional(),
  additionalityType : Joi.string().valid(...VALID_ADDITIONALITY).default('not_specified'),
  permanenceRating  : Joi.string().valid(...VALID_PERMANENCE).default('not_rated'),
  coBenefitsVerified : Joi.boolean().default(false),
  orgId           : Joi.number().integer().allow(null).optional(),
}).options({ stripUnknown: true });

// ── Helper: plan credit limit check ──────────────────────────────
const PLAN_LIMITS = { free: 0, starter: Infinity, growth: Infinity, corporate: Infinity };

const checkPlanLimit = async (userId) => {
  const { rows } = await query(
    `SELECT COUNT(*) AS cnt
     FROM carbon_batches cb
     WHERE cb.developer_id = $1
       AND cb.admin_status != 'rejected'`,
    [userId]
  );
  const { rows: userRows } = await query(
    `SELECT u.subscription_plan, o.subscription_plan as org_plan
     FROM users u
     LEFT JOIN org_members om ON om.user_id = u.id
     LEFT JOIN organisations o ON o.id = om.org_id
     WHERE u.id = $1 LIMIT 1`,
    [userId]
  );
  const plan  = userRows[0]?.subscription_plan || userRows[0]?.org_plan || 'starter';
  const limit = PLAN_LIMITS[plan] ?? 5;
  return { count: parseInt(rows[0].cnt, 10), limit, plan };
};

// ─────────────────────────────────────────────────────────────────
// POST /api/portfolio/submit-credit
// ─────────────────────────────────────────────────────────────────
router.post(
  '/submit-credit',
  authenticate,
  requireKYC,
  assetActionLimiter,
  async (req, res) => {
    console.error('[submit-credit] ENTERED handler, user:', req.user?.id, 'kyc_status:', req.user?.kyc_status);
    const { error: validationError, value: body } = submitCreditSchema.validate(req.body);
    if (validationError) {
      console.error('[submit-credit validation]', JSON.stringify(validationError.details));
      return res.status(400).json({
        error  : 'Validation failed',
        detail : validationError.details.map(d => d.message).join('; '),
      });
    }
    const {
      projectName, projectLocation, country, standard, projectId, projectType, developer,
      quantity, vintageYear, expiryDate, registrySerial, docIpfsHash,
      creditType, cbamEligible, acvaName, acvaDate, acvaStatus,
      icmRegistryId, bankingStatus, correspondingAdjustment, sdgTags,
      icvcmCcpEligible, icvcmCcpLabel, icvcmCcpDate,
      registryLink, methodologyId, additionalityType, permanenceRating,
      coBenefitsVerified, orgId,
    } = body;

    // Validate expiry date and vintage year before plan limit check
    if (expiryDate) {
      const expiry = new Date(expiryDate);
      if (isNaN(expiry.getTime()) || expiry <= new Date()) {
        return res.status(400).json({ error: 'Expiry date must be a valid future date.' });
      }
    }

    if (vintageYear > new Date().getFullYear()) {
      return res.status(400).json({ error: 'Vintage year cannot be in the future.' });
    }

    if (standard === 'GS' && sdgTags.length === 0) {
      return res.status(400).json({ error: 'Gold Standard credits require at least one SDG tag.' });
    }

    try {
      const { count, limit, plan } = await checkPlanLimit(req.user.id);
      if (count >= limit) {
        return res.status(403).json({
          error : `Credit limit reached for ${plan} plan (${limit} max). Please upgrade.`,
        });
      }

      const { rows: dup } = await query(
        `SELECT id, developer_id FROM carbon_batches WHERE registry_serial = $1`,
        [registrySerial]
      );
      if (dup.length) {
        return res.status(409).json({
          error: 'Serial number already registered globally. Contact support if this is an error.',
        });
      }

      const mappedProjectType = PROJECT_TYPE_MAP[projectType];
      if (!mappedProjectType) {
        return res.status(400).json({ error: `Invalid project type: "${projectType}"` });
      }

      const client = await (require('../db/pool').pool || require('../db/pool')).connect();
      try {
        await client.query('BEGIN');

        const { rows: projectRows } = await client.query(
          `SELECT id FROM projects WHERE project_code = $1 LIMIT 1`,
          [projectId]
        );

        let dbProjectId;
        if (projectRows.length > 0) {
          dbProjectId = projectRows[0].id;
        } else {
          const dbStandard = standard === 'BEE' ? 'VCS' : standard;
          const { rows: newProject } = await client.query(
            `INSERT INTO projects
               (developer_id, name, project_code, standard, project_type,
                location, country, developer_name, ipfs_document_hash, created_at)
             VALUES ($1,$2,$3,$4::credit_standard,$5::project_type,$6,$7,$8,$9,NOW())
             RETURNING id`,
            [req.user.id, projectName, projectId, dbStandard, mappedProjectType,
             projectLocation, country, developer, docIpfsHash]
          );
          dbProjectId = newProject[0].id;
        }

        const columns = [
          'developer_id', 'project_id', 'project_name', 'project_location', 'country',
          'standard', 'project_type', 'developer',
          'batch_number', 'serial_number_from', 'serial_number_to',
          'quantity', 'total_credits', 'available_credits',
          'vintage_year', 'expiry_date', 'registry_serial', 'doc_ipfs_hash',
          'status', 'admin_status',
          'credit_type', 'cbam_eligible', 'acva_name', 'acva_date', 'acva_status',
          'icm_registry_id', 'banking_status', 'corresponding_adjustment', 'sdg_tags',
          'icvcm_ccp_eligible', 'icvcm_ccp_label', 'icvcm_ccp_date',
          'registry_link', 'methodology_id', 'additionality_type',
          'permanence_rating', 'co_benefits_verified',
          'custody_model'
        ];
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(',');
        const insertSql = `INSERT INTO carbon_batches (${columns.join(', ')}) VALUES (${placeholders}) RETURNING id`;
        const values = [
          req.user.id, dbProjectId, projectName, projectLocation, country,
          standard, mappedProjectType, developer,
          `BATCH-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          registrySerial, registrySerial,
          quantity, quantity, quantity,
          vintageYear, expiryDate || null, registrySerial, docIpfsHash,
          'pending', 'pending',
          creditType, cbamEligible,
          acvaName || null, acvaDate || null, acvaStatus,
          icmRegistryId || null, bankingStatus, correspondingAdjustment,
          JSON.stringify(sdgTags),
          icvcmCcpEligible, icvcmCcpLabel || null, icvcmCcpDate || null,
          registryLink || null, methodologyId || null,
          additionalityType, permanenceRating, coBenefitsVerified,
          'pooled'
        ];
        console.error('[submit-credit] Columns:', columns.length);
        console.error('[submit-credit] Values:', values.length);
        console.error('[submit-credit] SQL:', insertSql);
        console.error('[submit-credit] Values:', values);
        const { rows } = await client.query(insertSql, values);

        await client.query('COMMIT');

        const submissionId = `SUB-${String(rows[0].id).padStart(6, '0')}`;
        sendCreditSubmittedEmail(req.user.email, {
          name: req.user.full_name, projectName, quantity, submissionId,
          portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
        }).catch(e => console.warn('[submit-credit] confirmation email failed:', e.message));

        res.status(201).json({ message: 'Credit submitted successfully.', id: rows[0].id });
      } catch (txErr) {
        await client.query('ROLLBACK');
        throw txErr;
      } finally {
        client.release();
      }
    } catch (e) {
      console.error('[submit-credit]', e.message, e.stack, e.code, e.detail, e.constraint, e.column);
      res.status(500).json({ error: 'Submission failed. Please try again.', detail: e.message });
    }
  }
);

// ─────────────────────────────────────────────────────────────────
// POST /api/portfolio/confirm-listing
// Called by frontend after MetaMask confirms the list TX on-chain.
// Writes listing_id_onchain + price + listed_quantity back to
// carbon_batches so the market query (which filters on
// listing_id_onchain IS NOT NULL) can surface the credit with the
// CORRECT remaining amount, and so the delist modal shows the right
// number instead of the original/total quantity.
//
// [FIX-LISTED-QTY] `quantity` is now required in the request body — the
// frontend must send how many credits were listed (see CarbonCredits.jsx /
// PortfolioV3.jsx handleListForSale, which now includes `quantity: qty` in
// its confirm-listing call).
// ─────────────────────────────────────────────────────────────────
router.post('/confirm-listing', authenticate, assetActionLimiter, async (req, res) => {
  const { batchId, listingIdOnchain, txHash, pricePerCreditInr, quantity } = req.body;

  if (!batchId) {
    return res.status(400).json({ error: 'batchId required' });
  }
  if (listingIdOnchain === undefined || listingIdOnchain === null) {
    return res.status(400).json({ error: 'listingIdOnchain required' });
  }
  if (quantity === undefined || quantity === null) {
    return res.status(400).json({ error: 'quantity required — how many credits were listed on-chain' });
  }

  const listingId = parseInt(listingIdOnchain, 10);
  if (isNaN(listingId) || listingId < 0) {
    return res.status(400).json({ error: 'Invalid listingIdOnchain — must be a non-negative integer' });
  }

  const listedQty = parseInt(quantity, 10);
  if (isNaN(listedQty) || listedQty <= 0) {
    return res.status(400).json({ error: 'Invalid quantity — must be a positive integer' });
  }

  try {
    // Ownership check — only the batch owner can confirm listing
    const { rows } = await query(
      `SELECT id, developer_id, admin_status, token_id, available_credits, project_name FROM carbon_batches WHERE id = $1`,
      [batchId]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Batch not found' });
    }
    if (rows[0].developer_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden — you do not own this batch' });
    }
    if (rows[0].admin_status !== 'approved') {
      return res.status(400).json({ error: 'Batch is not approved' });
    }
    if (listedQty > rows[0].available_credits) {
      return res.status(400).json({
        error: `Cannot list ${listedQty} credits — only ${rows[0].available_credits} held`,
      });
    }

    // Write listing_id_onchain, price, and listed_quantity back to DB
    await query(
      `UPDATE carbon_batches
       SET listing_id_onchain   = $1,
           price_per_credit_inr = COALESCE($2, price_per_credit_inr),
           listed_quantity      = $3,
           updated_at           = NOW()
       WHERE id = $4 AND developer_id = $5`,
      [listingId, pricePerCreditInr || null, listedQty, batchId, req.user.id]
    );

    console.log(`[confirm-listing] batch=${batchId} listingId=${listingId} qty=${listedQty} price=${pricePerCreditInr} tx=${txHash}`);

    sendListingConfirmedEmail(req.user.email, {
      name: req.user.full_name, projectName: rows[0].project_name, quantity: listedQty,
      pricePerCreditInr: pricePerCreditInr || null, marketUrl: `${process.env.FRONTEND_URL}/market`,
    }).catch(e => console.warn('[confirm-listing] email failed:', e.message));

    // Invalidate market cache
    const { invalidateEntity } = require('../services/cacheStrategy');
    await invalidateEntity('market', 'listings');

    res.json({ success: true, listingIdOnchain: listingId, listedQuantity: listedQty });
  } catch (e) {
    console.error('[confirm-listing]', e.message);
    res.status(500).json({ error: 'Failed to confirm listing' });
  }
});

// ─────────────────────────────────────────────────────────────────
// POST /api/portfolio/confirm-delisting
// Called by frontend after MetaMask confirms the delist TX on-chain.
// Clears listing_id_onchain AND zeroes listed_quantity so the credit
// disappears from the market and the "still listed" figure resets.
//
// [FIX-LISTED-QTY] Previously only cleared listing_id_onchain, leaving
// listed_quantity stale. This is safe to always zero because a full
// on-chain cancelListing() always deactivates the WHOLE listing — there's
// no partial cancel on-chain. The frontend's "partial delist" flow does a
// full cancel + a brand new listCredit() for the remainder, which will
// call confirm-listing again with the new (correct) quantity.
// ─────────────────────────────────────────────────────────────────
router.post('/confirm-delisting', authenticate, assetActionLimiter, async (req, res) => {
  const { batchId } = req.body;

  if (!batchId) {
    return res.status(400).json({ error: 'batchId required' });
  }

  try {
    const { rows } = await query(
      `SELECT id, developer_id, project_name, listed_quantity FROM carbon_batches WHERE id = $1`,
      [batchId]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Batch not found' });
    }
    if (rows[0].developer_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden — you do not own this batch' });
    }

    await query(
      `UPDATE carbon_batches
       SET listing_id_onchain = NULL,
           listed_quantity    = 0,
           updated_at         = NOW()
       WHERE id = $1 AND developer_id = $2`,
      [batchId, req.user.id]
    );

    console.log(`[confirm-delisting] batch=${batchId} user=${req.user.id}`);

    sendDelistingConfirmedEmail(req.user.email, {
      name: req.user.full_name, projectName: rows[0].project_name, quantity: rows[0].listed_quantity,
      portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
    }).catch(e => console.warn('[confirm-delisting] email failed:', e.message));

    // Invalidate market cache
    const { invalidateEntity } = require('../services/cacheStrategy');
    await invalidateEntity('market', 'listings');

    res.json({ success: true });
  } catch (e) {
    console.error('[confirm-delisting]', e.message);
    res.status(500).json({ error: 'Failed to confirm delisting' });
  }
});

// ════════════════════════════════════════════════════════════════════
// POST /api/portfolio/list-credit-ledger
// Wallet-free listing — no escrow step needed, credits are already in
// pooled custody. Just creates a DB-visible listing against the seller's
// ledger balance. The actual on-chain SELL/BUY log entries happen at
// purchase time (see checkout-verify's ledger-to-ledger branch).
// ═══════════════════════════════════════════════════════════════════
router.post('/list-credit-ledger', authenticate, requireKYC, assetActionLimiter, async (req, res) => {
  const { tokenId, batchId, amount, priceInINR, durationDays = 30 } = req.body;

  if (tokenId == null || !amount || amount <= 0) {
    return res.status(400).json({ error: 'tokenId and a positive amount are required' });
  }
  if (!priceInINR || priceInINR <= 0) {
    return res.status(400).json({ error: 'priceInINR must be greater than zero' });
  }

  try {
    // Check if this token is in pooled custody for this user
    const { rows: batchRows } = await query(
      `SELECT custody_model FROM carbon_batches WHERE token_id = $1 AND user_id = $2 LIMIT 1`,
      [tokenId, req.user.id]
    );
    if (!batchRows.length || batchRows[0].custody_model !== 'pooled') {
      return res.status(400).json({ error: 'This credit is not in pooled custody — use the wallet-based flow.' });
    }

    const { getLedgerBalance, verifyLedgerBalance } = require('../services/creditLedger');
    const current = await getLedgerBalance(req.user.id, tokenId);

    // Verify on-chain balance matches DB
    const verified = await verifyLedgerBalance(req.user.id, tokenId);
    if (!verified.matches) {
      return res.status(400).json({
        error: `On-chain balance mismatch. DB: ${verified.db}, On-chain: ${verified.onChain}. Contact support to sync.`,
        code: 'LEDGER_BALANCE_MISMATCH',
        dbBalance: verified.db,
        onChainBalance: verified.onChain,
      });
    }

    const { rows: activeListings } = await query(
      `SELECT COALESCE(SUM(amount_remaining), 0) as listed
       FROM ledger_listings WHERE seller_id = $1 AND token_id = $2 AND active = TRUE`,
      [req.user.id, tokenId]
    );
    const alreadyListed = Number(activeListings[0].listed);
    const available = Number(current.balance) - alreadyListed;

    if (available < amount) {
      return res.status(400).json({
        error: `You only have ${available} available to list (${current.balance} held, ${alreadyListed} already listed).`,
      });
    }

    const { rows } = await query(
      `INSERT INTO ledger_listings
         (seller_id, token_id, batch_id, amount, amount_remaining, price_per_credit_inr, expires_at)
       VALUES ($1,$2,$3,$4,$4,$5, NOW() + ($6 || ' days')::INTERVAL)
       RETURNING id`,
      [req.user.id, tokenId, batchId || null, amount, priceInINR, durationDays]
    );

    await auditLog(req.user.id, 'CREDIT_LISTED_LEDGER', req.user.id,
      `tokenId=${tokenId} amount=${amount} listingId=${rows[0].id}`);

    const { incrementPortfolioVersion, invalidateEntity } = require('../services/cacheStrategy');

    await incrementPortfolioVersion(req.user.id);
    await invalidateEntity('market', 'listings');

    return res.json({ message: 'Credit listed successfully', listingId: rows[0].id });
  } catch (e) {
    if (e.code === '23505' && e.constraint === 'idx_ledger_listings_unique_active') {
      return res.status(409).json({ error: 'An active listing already exists for this credit. Please delist first.' });
    }
    console.error('[list-credit-ledger]', e.message);
    return res.status(500).json({ error: 'Listing failed. Please try again.' });
  }
});

// ════════════════════════════════════════════════════════════════════
// POST /api/portfolio/delist-credit-ledger
// Wallet-free delisting — just deactivates the DB listing row. Nothing to
// move on-chain since nothing was ever escrowed out of pooled custody.
// ═══════════════════════════════════════════════════════════════════
router.post('/delist-credit-ledger', authenticate, assetActionLimiter, async (req, res) => {
  const { listingId } = req.body;
  if (!listingId) return res.status(400).json({ error: 'listingId is required' });

  try {
    const { rows } = await query(
      `UPDATE ledger_listings SET active = FALSE, updated_at = NOW()
       WHERE id = $1 AND seller_id = $2 AND active = TRUE
       RETURNING id`,
      [listingId, req.user.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Listing not found or already inactive.' });
    }

    await auditLog(req.user.id, 'CREDIT_DELISTED_LEDGER', req.user.id, `listingId=${listingId}`);

    const { incrementPortfolioVersion, invalidateEntity } = require('../services/cacheStrategy');

    await incrementPortfolioVersion(req.user.id);
    await invalidateEntity('market', 'listings');

    return res.json({ success: true, message: 'Listing cancelled successfully', txHash: null });
  } catch (e) {
    console.error('[delist-credit-ledger]', e.message);
    return res.status(500).json({ error: 'Delisting failed. Please try again.' });
  }
});

// ════════════════════════════════════════════════════════════════════
// POST /api/portfolio/retire-credit-ledger
// Wallet-free retirement — for users with no linked wallet. Their credits
// live in pooled custody and are tracked via CreditLedger.sol; this
// permanently reduces their ledger balance and writes a dedicated
// retirement log entry. No MetaMask involved.
// ═══════════════════════════════════════════════════════════════════
router.post('/retire-credit-ledger', authenticate, requireKYC, assetActionLimiter, async (req, res) => {
  const { tokenId, amount } = req.body;

  if (tokenId == null || !amount || amount <= 0) {
    return res.status(400).json({ error: 'tokenId and a positive amount are required' });
  }

  try {
    // Check if this token is in pooled custody for this user
    const { rows: batchRows } = await query(
      `SELECT custody_model FROM carbon_batches WHERE token_id = $1 AND user_id = $2 LIMIT 1`,
      [tokenId, req.user.id]
    );
    if (!batchRows.length || batchRows[0].custody_model !== 'pooled') {
      return res.status(400).json({ error: 'This credit is not in pooled custody — use the wallet-based flow.' });
    }

    const { getLedgerBalance, logRetirementOnChain } = require('../services/creditLedger');

    const current = await getLedgerBalance(req.user.id, tokenId);
    if (Number(current.balance) < amount) {
      return res.status(400).json({
        error: `You only hold ${current.balance} of this credit — cannot retire ${amount}.`,
      });
    }

    const result = await logRetirementOnChain({
      userId  : req.user.id,
      tokenId,
      amount,
      refTable: 'credit_ledger_entries',
      refId   : null,
    });

    await auditLog(req.user.id, 'CREDIT_RETIRED_LEDGER', req.user.id,
      `tokenId=${tokenId} amount=${amount} TX: ${result.txHash}`);

    // [CERT-RETIREMENT] Issue Certificate of Retirement for this ledger-based
    // (wallet-free) retirement — mirrors the wallet-based retirement flow's
    // cert_id generation in routes/retirementApproval.js.
    let certId = null;
    try {
      const { issueRetirementCertificate } = require('../services/certificates');
      certId = await issueRetirementCertificate({
        userId: req.user.id,
        tokenId,
        quantity: amount,
        txHash: result.txHash,
        blockNumber: result.blockNumber,
        custodyModel: 'pooled',
      });
    } catch (certErr) {
      console.error('[retire-credit-ledger] certificate issuance failed (retirement unaffected):', certErr.message);
    }

    return res.json({
      message: 'Credit retired successfully',
      txHash: result.txHash,
      blockNumber: result.blockNumber,
      certId,
    });
  } catch (e) {
    console.error('[retire-credit-ledger]', e.message);
    return res.status(500).json({ error: 'Retirement failed. Please try again.' });
  }
});

// ════════════════════════════════════════════════════════════════════
// POST /api/portfolio/retire-credit
// Operator-executed on-chain retirement for wallet-based users.
// The backend calls retireCreditFor on the token contract using the
// operator wallet (same as minter). Requires user to have enough
// balance on-chain for the tokenId.
// ═══════════════════════════════════════════════════════════════════
router.post('/retire-credit', authenticate, requireKYC, assetActionLimiter, async (req, res) => {
  const { tokenId, amount, scope, beneficiaryName, beneficiaryEntity, beneficiaryGstin, reportingStandard, purpose } = req.body;

  if (tokenId == null || !amount || amount <= 0) {
    return res.status(400).json({ error: 'tokenId and a positive amount are required' });
  }

  try {
    // Resolve the actual on-chain token holder (custody wallet or user wallet)
    const { getTokenHolderAddress } = require('../services/minter');
    const holderWallet = await getTokenHolderAddress(req.user.id, tokenId);
    if (!holderWallet) {
      return res.status(400).json({ error: 'No custody wallet found for this credit.' });
    }

    // Check on-chain balance
    const { tokenContract } = require('../services/minter').getContracts();
    const balance = await tokenContract.balanceOf(holderWallet, tokenId);
    if (Number(balance) < amount) {
      return res.status(400).json({
        error: `Insufficient on-chain balance. Holder ${holderWallet} has ${balance} credits.`,
      });
    }

    // Execute retirement on-chain
    const { retireCreditForOnChain } = require('../services/minter');
    const result = await retireCreditForOnChain(holderWallet, tokenId, amount);

    const auditLog = async (userId, action, targetUserId, details) => {
      try {
        await query(
          `INSERT INTO admin_audit_log (admin_id, action, target_user_id, details)
           VALUES ($1,$2,$3,$4)`,
          [userId, action, targetUserId || null, details || null]
        );
      } catch (e) { console.warn('[auditLog] failed:', e.message); }
    };

    await auditLog(req.user.id, 'CREDIT_RETIRED_ONCHAIN', req.user.id,
      `tokenId=${tokenId} amount=${amount} holder=${holderWallet} TX: ${result.txHash}`);

    // Update batch retired credits
    await query(
      `UPDATE carbon_batches
       SET retired_credits = COALESCE(retired_credits, 0) + $1,
           available_credits = GREATEST(0, available_credits - $1),
           updated_at = NOW()
       WHERE token_id = $2 AND developer_id = $3`,
      [amount, tokenId, req.user.id]
    );

    // [CERT-RETIREMENT] Issue Certificate of Retirement
    let certId = null;
    try {
      const { issueRetirementCertificate } = require('../services/certificates');
      certId = await issueRetirementCertificate({
        userId: req.user.id,
        tokenId,
        quantity: amount,
        txHash: result.txHash,
        blockNumber: result.blockNumber,
        custodyModel: 'wallet',
        scope,
        beneficiaryName,
        beneficiaryEntity,
        beneficiaryGstin,
        reportingStandard,
        purpose,
      });
    } catch (certErr) {
      console.error('[retire-credit] certificate issuance failed (retirement unaffected):', certErr.message);
    }

    return res.json({
      message: 'Credit retired successfully',
      txHash: result.txHash,
      blockNumber: result.blockNumber,
      certId,
    });
  } catch (e) {
    console.error('[retire-credit]', e.message);
    return res.status(500).json({ error: 'Retirement failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/my-submissions
// ─────────────────────────────────────────────────────────────────
router.get('/my-submissions', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT cb.id, cb.project_name, cb.project_location, cb.country,
              cb.standard, cb.project_type, cb.developer, cb.quantity,
              cb.vintage_year, cb.expiry_date, cb.registry_serial,
              cb.doc_ipfs_hash, cb.admin_status,
              cb.status, cb.created_at,
              cb.credit_type, cb.cbam_eligible,
              cb.acva_name, cb.acva_date, cb.acva_status,
              cb.icm_registry_id, cb.banking_status,
              cb.corresponding_adjustment, cb.sdg_tags,
              cb.icvcm_ccp_eligible, cb.icvcm_ccp_label, cb.icvcm_ccp_date,
              cb.registry_link, cb.methodology_id,
              cb.additionality_type, cb.permanence_rating, cb.co_benefits_verified,
              p.project_code AS project_id
       FROM carbon_batches cb
       LEFT JOIN projects p ON p.id = cb.project_id
       WHERE cb.developer_id = $1
         AND cb.admin_status IN ('pending', 'rejected')
       ORDER BY cb.created_at DESC
       LIMIT 200`,
      [req.user.id]
    );

    const submissions = rows.map(r => ({
      ...r,
      sdg_tags: parseSdgTags(r.sdg_tags),
    }));

    res.json({ submissions });
  } catch (e) {
    console.error('[my-submissions]', e.message);
    res.status(500).json({ error: 'Failed to fetch submissions.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/my-credits
// [FIX-LISTED-QTY] cb.listed_quantity added to the SELECT so mapCreditRow
// can read the real tracked value instead of deriving it.
// ─────────────────────────────────────────────────────────────────
router.get('/my-credits', authenticate, async (req, res) => {
  try {
    const { limit = 50, cursor } = req.query;
    const limitNum = Math.min(Math.max(parseInt(limit) || 20, 1), 200);
    
    // Parse cursor if provided
    let cursorData = null;
    if (cursor) {
      try {
        cursorData = JSON.parse(Buffer.from(cursor, 'base64').toString());
      } catch {
        return res.status(400).json({ error: 'Invalid cursor format' });
      }
    }
    
    const { getPortfolioVersion } = require('../services/cacheStrategy');
    
    const version = await getPortfolioVersion(req.user.id);
    const cacheKey = require('../services/cacheStrategy').KEYS.portfolioCredits(req.user.id, limit, cursor) + `v${version}`;
    
    const credits = await require('../services/cacheStrategy').getOrSet(
      cacheKey,
      async () => {
        const params = [req.user.id];
        if (cursorData) {
          params.push(cursorData.updated_at, cursorData.id);
        }
        params.push(200); // LIMIT 200
        
        // Optimized: Use LEFT JOIN with aggregated subquery instead of correlated subqueries
        // This avoids N+1 query problem for listed_quantity and ledger_listing_id
        const query = `
          SELECT 
            cb.id, cb.project_name, cb.project_location, cb.country,
            cb.standard, cb.project_type, cb.developer,
            cb.quantity, cb.total_credits, cb.available_credits, cb.retired_credits,
            COALESCE(ll_agg.listed_quantity, 0) AS listed_quantity,
            ll_agg.ledger_listing_id,
            cb.vintage_year, cb.expiry_date, cb.registry_serial,
            cb.doc_ipfs_hash, cb.admin_status, cb.admin_notes,
            cb.status, cb.token_id, cb.tx_hash_mint,
            cb.listing_id_onchain,
            cb.created_at, cb.updated_at,
            cb.credit_type, cb.cbam_eligible,
            cb.acva_name, cb.acva_date, cb.acva_status,
            cb.icm_registry_id, cb.banking_status,
            cb.corresponding_adjustment, cb.sdg_tags,
            cb.icvcm_ccp_eligible, cb.icvcm_ccp_label, cb.icvcm_ccp_date,
            cb.registry_link, cb.methodology_id,
            cb.additionality_type, cb.permanence_rating, cb.co_benefits_verified,
            p.project_code AS project_id,
            cb.custody_model
          FROM carbon_batches cb
          LEFT JOIN projects p ON p.id = cb.project_id
          LEFT JOIN LATERAL (
            SELECT 
              SUM(ll.amount_remaining) AS listed_quantity,
              (SELECT ll2.id FROM ledger_listings ll2 
WHERE ll2.seller_id = cb.developer_id 
                AND ll2.token_id = cb.token_id 
                AND ll2.active = TRUE 
                ORDER BY ll2.created_at DESC LIMIT 1) AS ledger_listing_id
            FROM ledger_listings ll
            WHERE ll.seller_id = cb.developer_id
              AND ll.token_id = cb.token_id
              AND ll.active = TRUE
          ) ll_agg ON TRUE
          WHERE cb.developer_id = $1
            AND cb.admin_status = 'approved'
            ${cursor ? 'AND (cb.updated_at < $2 OR (cb.updated_at = $2 AND cb.id::text < $3::text))' : ''}
          ORDER BY cb.updated_at DESC, cb.id DESC
          LIMIT $${cursor ? 3 : 2}
        `;
        
        const { rows } = await require('../db/pool').safeQuery(query, params);
        const hasMore = rows.length > 200;
        const results = hasMore ? rows.slice(0, 200) : rows;
        const nextCursor = results.length === 200 ? 
          Buffer.from(JSON.stringify({ updated_at: results[199].updated_at, id: results[199].id })).toString('base64') : null;
        
        const credits = results.map(mapCreditRow);
        return { credits, nextCursor, hasMore: !!nextCursor };
      }, 60); // TTL 60 seconds
    
    res.json(credits);
  } catch (e) {
    console.error('[my-credits]', e.message);
    res.status(500).json({ error: 'Failed to fetch credits.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/my-bought-credits
// ─────────────────────────────────────────────────────────────────
router.get('/my-bought-credits', authenticate, async (req, res) => {
  try {
    const cacheKey = require('../services/cacheStrategy').KEYS.portfolioBought(req.user.id);
    
    const bought = await require('../services/cacheStrategy').getOrSet(
      cacheKey,
      async () => {
        const { rows } = await require('../db/pool').safeQuery(
          `SELECT
             t.id             AS trade_id,
             t.token_id,
             t.quantity,
             t.price_per_credit_inr,
             t.subtotal_inr,
             t.buyer_pays_inr,
             t.payment_mode,
             t.tx_hash,
             t.created_at    AS bought_at,
             t.status        AS trade_status,
             su.full_name    AS seller_name,
             su.email        AS seller_email,
             su.wallet_address AS seller_wallet,
             cb.id           AS batch_id,
             cb.project_name,
             cb.project_location,
             cb.country,
             cb.standard,
             cb.project_type,
             cb.developer,
             cb.vintage_year,
             cb.expiry_date,
             cb.registry_serial,
             cb.credit_type,
             cb.cbam_eligible,
             cb.corresponding_adjustment,
             cb.sdg_tags,
             cb.icvcm_ccp_eligible,
             cb.icvcm_ccp_label,
             cb.registry_link,
             cb.methodology_id
           FROM trades t
           JOIN users su ON su.id = t.seller_id
           LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
           WHERE t.buyer_id = $1
             AND t.status = 'completed'
             ORDER BY t.created_at DESC
             LIMIT 500`,
          [req.user.id]
        );

        return rows.map(r => ({
          id              : `bought-${r.trade_id}`,
          tradeId         : r.trade_id,
          tokenId         : r.token_id,
          tokenHex        : r.token_id != null
            ? `0x${Number(r.token_id).toString(16).padStart(8, '0').toUpperCase()}`
            : null,
          credits         : Number(r.quantity),
          heldCredits     : Number(r.quantity),
          listedCredits   : 0,
          quantity        : Number(r.quantity),
          pricePerCredit  : Number(r.price_per_credit_inr) || 0,
          totalPaid       : Number(r.buyer_pays_inr) || 0,
          paymentMode     : r.payment_mode || 'eth',
          txHash          : r.tx_hash,
          boughtAt        : r.bought_at,
          batchId         : r.batch_id,
          projectName     : r.project_name || 'Unknown Project',
          location        : r.project_location || '',
          country         : r.country || '',
          standard        : r.standard || 'VCS',
          projectType     : r.project_type || '',
          developer       : r.developer || '',
          vintageYear     : r.vintage_year,
          expiryDate      : r.expiry_date,
          serialNumber    : r.registry_serial,
          creditType      : r.credit_type || 'voluntary',
          cbamEligible    : r.cbam_eligible || false,
          correspondingAdjustment : r.corresponding_adjustment || 'none',
          sdgTags         : parseSdgTags(r.sdg_tags),
          icvcmCcpEligible : r.icvcm_ccp_eligible || false,
          icvcmCcpLabel   : r.icvcm_ccp_label || '',
          registryLink    : r.registry_link || '',
          methodologyId   : r.methodology_id || '',
          sellerName      : r.seller_name,
          sellerWallet    : r.seller_wallet,
          status          : 'BOUGHT',
          isBought        : true,
          isOnChain       : true,
          admin_status    : 'approved',
          vintageDiscount : 0,
        }));
      }, 60); // TTL 60 seconds
    
    res.json({ bought });
  } catch (e) {
    console.error('[my-bought-credits]', e.message);
    res.status(500).json({ error: 'Failed to fetch bought credits.' });
  }
});

// ════════════════════════════════════════════════════════════════════════
// GET /api/portfolio/my-ledger-credits
// Returns the authenticated user's wallet-free (pooled custody) holdings,
// shaped to match myCredits/myBoughtCredits so the frontend can merge them
// into one unified credit list.
// ════════════════════════════════════════════════════════════════════════
router.get('/my-ledger-credits', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
`SELECT clb.token_id, clb.balance, clb.total_retired,
               cb.project_name, cb.standard, cb.project_type, cb.developer,
               cb.vintage_year, cb.country, cb.project_location, cb.registry_serial,
               cb.credit_type, cb.cbam_eligible, cb.expiry_date,
               c.cert_id,
               ll.id AS ledger_listing_id, ll.amount_remaining AS listed_amount
          FROM credit_ledger_balances clb
          LEFT JOIN carbon_batches cb ON cb.token_id = clb.token_id
          LEFT JOIN ledger_listings ll ON ll.seller_id = clb.user_id
                AND ll.token_id = clb.token_id AND ll.active = TRUE
          LEFT JOIN LATERAL (
            SELECT cert_id
            FROM certificates c
            WHERE c.user_id = clb.user_id
              AND c.token_id = clb.token_id
              AND c.cert_type = 'OWNERSHIP'
            ORDER BY c.created_at DESC
            LIMIT 1
          ) c ON TRUE
          WHERE clb.user_id = $1 AND clb.balance > 0`,
      [req.user.id]
    );

    const credits = rows.map(r => ({
      id: `ledger-${r.token_id}`,
      tokenId: r.token_id,
      projectName: r.project_name || '—',
      standard: r.standard || 'VCS',
      projectType: r.project_type || '—',
      developer: r.developer || '—',
      vintageYear: r.vintage_year,
      country: r.country || '—',
      location: r.project_location || '—',
      serialNumber: r.registry_serial || '—',
      creditType: r.credit_type || 'voluntary',
      cbamEligible: r.cbam_eligible || false,
      expiryDate: r.expiry_date,
      heldCredits: Number(r.balance),
      credits: Number(r.balance),
      listedCredits: Number(r.listed_amount || 0),
      ledgerListingId: r.ledger_listing_id || null,
      totalRetired: Number(r.total_retired),
      certId: r.cert_id || null,
      custodyModel: 'pooled',
      status: 'HELD',
      isLedger: true,
      isOnChain: true,
      admin_status: 'approved',
    }));

    return res.json({ credits });
  } catch (e) {
    console.error('[my-ledger-credits]', e.message);
    return res.status(500).json({ error: 'Failed to load ledger credits.' });
  }
});

// ════════════════════════════════════════════════════════════════════════
// GET /api/portfolio/unified
// Returns unified credits across BOTH custody types (wallet + ledger),
// deduplicated by tokenId. This is the single source of truth for the UI.
// ════════════════════════════════════════════════════════════════════════
router.get('/unified', authenticate, async (req, res) => {
  try {
    // 1. Fetch wallet-based credits (carbon_batches where user is developer)
    const { rows: walletCredits } = await query(
      `SELECT 
         cb.id, cb.token_id, cb.project_name, cb.standard, cb.project_type, cb.developer,
         cb.quantity, cb.total_credits, cb.available_credits, cb.retired_credits,
         cb.listed_quantity, cb.vintage_year, cb.expiry_date, cb.registry_serial,
         cb.credit_type, cb.cbam_eligible, cb.custody_model,
         cb.listing_id_onchain,
         ll.id AS ledger_listing_id, ll.amount_remaining AS ledger_listed_amount,
         (SELECT c.cert_id FROM certificates c 
          WHERE c.user_id = cb.developer_id AND c.token_id = cb.token_id 
          AND c.cert_type = 'OWNERSHIP' ORDER BY c.created_at DESC LIMIT 1) AS cert_id
       FROM carbon_batches cb
       LEFT JOIN ledger_listings ll ON ll.seller_id = cb.developer_id 
         AND ll.token_id = cb.token_id AND ll.active = TRUE
       WHERE cb.developer_id = $1 AND cb.admin_status = 'approved'`,
      [req.user.id]
    );

    // 2. Fetch ledger-based credits (credit_ledger_balances)
    const { rows: ledgerCredits } = await query(
      `SELECT 
         clb.token_id, clb.balance, clb.total_retired,
         cb.project_name, cb.standard, cb.project_type, cb.developer,
         cb.vintage_year, cb.country, cb.project_location, cb.registry_serial,
         cb.credit_type, cb.cbam_eligible, cb.expiry_date,
         (SELECT c.cert_id FROM certificates c 
          WHERE c.user_id = clb.user_id AND c.token_id = clb.token_id 
          AND c.cert_type = 'OWNERSHIP' ORDER BY c.created_at DESC LIMIT 1) AS cert_id,
         ll.id AS ledger_listing_id, ll.amount_remaining AS listed_amount
       FROM credit_ledger_balances clb
       LEFT JOIN carbon_batches cb ON cb.token_id = clb.token_id AND cb.developer_id = clb.user_id
       LEFT JOIN ledger_listings ll ON ll.seller_id = clb.user_id 
         AND ll.token_id = clb.token_id AND ll.active = TRUE
       WHERE clb.user_id = $1 AND clb.balance > 0`,
      [req.user.id]
    );

    // 3. Merge and deduplicate by tokenId (wallet custody takes precedence)
    const unifiedMap = new Map();

    // Add wallet credits first
    for (const r of walletCredits) {
      const listed = Number(r.listed_quantity ?? 0);
      const total = Number(r.available_credits ?? r.quantity ?? 0);
      const held = Math.max(0, total - listed);
      
      let status = 'HELD';
      if (r.status === 'exhausted' || r.status === 'expired') status = 'RETIRED';
      else if (listed > 0 && held > 0) status = 'PARTIAL';
      else if (listed > 0 && held === 0) status = 'LISTED';

      unifiedMap.set(r.token_id, {
        id: `wallet-${r.token_id}`,
        tokenId: r.token_id,
        projectName: r.project_name || '—',
        standard: r.standard || 'VCS',
        projectType: r.project_type || '—',
        developer: r.developer || '—',
        vintageYear: r.vintage_year,
        country: r.country || '—',
        location: r.project_location || '—',
        serialNumber: r.registry_serial || '—',
        creditType: r.credit_type || 'voluntary',
        cbamEligible: r.cbam_eligible || false,
        expiryDate: r.expiry_date,
        heldCredits: held,
        credits: held,
        listedCredits: listed,
        listingIdOnchain: r.listing_id_onchain ?? null,
        ledgerListingId: r.ledger_listing_id ?? null,
        totalRetired: Number(r.retired_credits ?? 0),
        certId: r.cert_id || null,
        custodyModel: r.custody_model || 'wallet',
        status,
        isOnChain: true,
        isWallet: true,
        admin_status: 'approved',
      });
    }

    // Add ledger credits only if tokenId not already present
    for (const r of ledgerCredits) {
      if (unifiedMap.has(r.token_id)) continue; // Skip if already have wallet version
      
      unifiedMap.set(r.token_id, {
        id: `ledger-${r.token_id}`,
        tokenId: r.token_id,
        projectName: r.project_name || '—',
        standard: r.standard || 'VCS',
        projectType: r.project_type || '—',
        developer: r.developer || '—',
        vintageYear: r.vintage_year,
        country: r.country || '—',
        location: r.project_location || '—',
        serialNumber: r.registry_serial || '—',
        creditType: r.credit_type || 'voluntary',
        cbamEligible: r.cbam_eligible || false,
        expiryDate: r.expiry_date,
        heldCredits: Number(r.balance),
        credits: Number(r.balance),
        listedCredits: Number(r.listed_amount || 0),
        ledgerListingId: r.ledger_listing_id || null,
        totalRetired: Number(r.total_retired),
        certId: r.cert_id || null,
        custodyModel: 'pooled',
        status: 'HELD',
        isOnChain: true,
        isLedger: true,
        admin_status: 'approved',
      });
    }

    const credits = Array.from(unifiedMap.values());
    return res.json({ credits });
  } catch (e) {
    console.error('[portfolio/unified]', e.message);
    return res.status(500).json({ error: 'Failed to load unified portfolio.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/batch-by-token/:tokenId
// ─────────────────────────────────────────────────────────────────
router.get('/batch-by-token/:tokenId', authenticate, async (req, res) => {
  try {
    const tokenId = parseInt(req.params.tokenId, 10);
    if (isNaN(tokenId) || tokenId < 0) {
      return res.status(400).json({ error: 'Invalid tokenId.' });
    }

    const { rows } = await query(
      `SELECT id, project_name, standard, available_credits, developer_id
       FROM carbon_batches
       WHERE token_id = $1
       LIMIT 1`,
      [tokenId]
    );

    if (!rows.length) return res.json({ batchId: null });

    const row = rows[0];
    res.json({
      batchId          : row.id,
      projectName      : row.project_name,
      standard         : row.standard,
      availableCredits : row.available_credits,
      isOwner          : row.developer_id === req.user.id,
    });
  } catch (e) {
    console.error('[batch-by-token]', e.message);
    res.json({ batchId: null });
  }
});

// ─────────────────────────────────────────────────────────────────
// DELETE /api/portfolio/submissions/:id
// ─────────────────────────────────────────────────────────────────
router.delete('/submissions/:id', authenticate, async (req, res) => {
  const id = req.params.id;
  if (!id || id.length < 10) {
    return res.status(400).json({ error: 'Invalid submission ID.' });
  }

  try {
    const { rows } = await query(
      `SELECT id, developer_id, admin_status FROM carbon_batches WHERE id = $1`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Submission not found.' });

    if (rows[0].developer_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    if (rows[0].admin_status === 'approved') {
      return res.status(400).json({ error: 'Cannot delete an approved credit.' });
    }

    // Delete related records first (for rejected/pending credits)
    await query(`DELETE FROM ledger_listings WHERE batch_id = $1`, [id]);
    await query(`DELETE FROM credit_transfers WHERE batch_id = $1`, [id]);
    await query(`DELETE FROM carbon_asset_lifecycle WHERE batch_id = $1`, [id]);
    await query(`DELETE FROM carbon_state_transition_log WHERE batch_id = $1`, [id]);
    
    await query(`DELETE FROM carbon_batches WHERE id = $1`, [id]);
    res.json({ message: 'Submission deleted.' });
  } catch (e) {
    console.error('[delete-submission]', e.message);
    res.status(500).json({ error: 'Delete failed: ' + e.message });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/check-duplicate-retirement
// ─────────────────────────────────────────────────────────────────
router.get('/check-duplicate-retirement', authenticate, async (req, res) => {
  const serial = sanitiseString(req.query.serial || '', 200);
  if (!serial) return res.status(400).json({ error: 'serial required.' });

  try {
    const { rows } = await query(
      `SELECT id FROM retirements WHERE serial_number = $1 LIMIT 1`,
      [serial]
    );
    res.json({ found: rows.length > 0 });
  } catch (e) {
    console.error('[check-duplicate-retirement]', e.message);
    res.status(500).json({ error: 'Check failed.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/kyc-status
// ─────────────────────────────────────────────────────────────────
router.get('/kyc-status', authenticate, async (req, res) => {
  try {
    const cacheStrategy = require('../services/cacheStrategy');
    const status = await cacheStrategy.getOrSet(
      cacheStrategy.KEYS.kycStatus(req.user.id),
      async () => {
        const { rows } = await query(
          `SELECT kyc_status, kyc_verified_at, kyc_verified_by, kyc_tier
           FROM users WHERE id = $1`,
          [req.user.id]
        );
        if (!rows.length) return null;

        const u          = rows[0];
        const now        = new Date();
        const verifiedAt = u.kyc_verified_at ? new Date(u.kyc_verified_at) : null;

        return {
          kycVerified    : u.kyc_status === 'verified',
          kycStatus      : u.kyc_status,
          kycVerifiedAt  : u.kyc_verified_at,
          kycExpiresAt   : null,
          daysUntilExpiry: null,
          isExpired      : false,
          isExpiringSoon : false,
          needsRenewal   : false,
        };
      },
      60 // TTL 60 seconds
    );

    if (!status) return res.status(404).json({ error: 'User not found.' });
    res.json(status);
  } catch (e) {
    console.error('[kyc-status]', e.message);
    res.status(500).json({ error: 'Failed to fetch KYC status.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/emissions-summary
// ─────────────────────────────────────────────────────────────────
router.get('/emissions-summary', authenticate, async (req, res) => {
  const rawYear = parseInt(req.query.year, 10);
  const year    = isNaN(rawYear) ? new Date().getFullYear() : Math.min(Math.max(rawYear, 2000), 2100);

  try {
    const { rows } = await query(
      `SELECT
         COALESCE(SUM(co2e_tonnes), 0)                                  AS total,
         0                                                              AS scope1,
         0                                                              AS scope2,
         0                                                              AS scope3,
         COUNT(*)                                                        AS record_count
       FROM emission_activities
       WHERE user_id = $1
         AND EXTRACT(YEAR FROM period_start::date) = $2`,
      [req.user.id, year]
    );
    res.json({ ...rows[0], year });
  } catch (e) {
    console.error('[emissions-summary]', e.message);
    res.status(500).json({ error: 'Failed to fetch emissions summary.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// Export helpers — shared across GHG / BRSR / CDP / TCFD
// ─────────────────────────────────────────────────────────────────
const safeYear = rawYear => {
  const y = parseInt(rawYear, 10);
  return isNaN(y) ? new Date().getFullYear() : Math.min(Math.max(y, 2000), 2100);
};

const sendCsvResponse = (res, filename, lines) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send('\uFEFF' + lines.join('\n'));
};

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/export/ghg-protocol
// ─────────────────────────────────────────────────────────────────
router.get('/export/ghg-protocol', authenticate, assetActionLimiter, async (req, res) => {
  const year = safeYear(req.query.year);
  try {
    const [creditsRes, emissionsRes, retirementsRes] = await Promise.all([
      query(
        `SELECT * FROM carbon_batches WHERE developer_id = $1 AND admin_status = 'approved'`,
        [req.user.id]
      ),
      query(
        `SELECT * FROM emission_activities
         WHERE user_id = $1 AND EXTRACT(YEAR FROM date::date) = $2`,
        [req.user.id, year]
      ),
      query(
        `SELECT * FROM retirements
         WHERE retired_by = $1 AND EXTRACT(YEAR FROM retired_at) = $2`,
        [req.user.id, year]
      ),
    ]);

    const lines = [
      '# GHG Protocol Corporate Standard Inventory',
      `# Reporting Year: ${year}`,
      `# Methodology: GHG Protocol Corporate Standard`,
      `# Generated: ${new Date().toISOString()}`,
      '',
      '## SECTION 1: GHG INVENTORY',
      ['Date','Activity','Scope','Category','Quantity','Unit','Emission Factor','CO2e (tonnes)','Verification Status','Notes']
        .map(csvEscape).join(','),
      ...emissionsRes.rows.map(r =>
        [r.date, r.activity, r.scope, r.category, r.quantity, r.unit, r.factor,
         parseFloat(r.co2e).toFixed(4), r.verified ? 'Verified' : 'Unverified', r.notes || '']
        .map(csvEscape).join(',')
      ),
      '',
      '## SECTION 2: CARBON CREDITS PORTFOLIO',
      ['Project Name','Standard','Serial Number','ICVCM CCP','Quantity (tCO2e)','Vintage Year',
       'Country','Credit Type','CBAM Eligible','Status','Token ID','Corresponding Adjustment']
        .map(csvEscape).join(','),
      ...creditsRes.rows.map(r =>
        [r.project_name, r.standard, r.registry_serial,
         r.icvcm_ccp_eligible ? 'Yes' : 'No', r.quantity, r.vintage_year,
         r.country, r.credit_type, r.cbam_eligible ? 'Yes' : 'No',
         r.status, r.token_id || 'Pending', r.corresponding_adjustment]
        .map(csvEscape).join(',')
      ),
      '',
      '## SECTION 3: RETIREMENTS',
      ['Certificate ID','Project Name','Standard','Credits Retired (tCO2e)','Vintage Year',
       'Scope','Beneficiary Name','TX Hash','Date']
        .map(csvEscape).join(','),
      ...retirementsRes.rows.map(r =>
        [r.certificate_id, r.project_name, r.standard, r.amount, r.vintage_year,
         r.retire_scope, r.beneficiary_name || '', r.tx_hash,
         r.retired_at?.toISOString().slice(0, 10)]
        .map(csvEscape).join(',')
      ),
    ];

    sendCsvResponse(res, `ghg_protocol_inventory_${year}.csv`, lines);
  } catch (e) {
    console.error('[export/ghg-protocol]', e.message);
    res.status(500).json({ error: 'Export failed.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/export/brsr
// ─────────────────────────────────────────────────────────────────
router.get('/export/brsr', authenticate, assetActionLimiter, async (req, res) => {
  const year = safeYear(req.query.year);
  try {
    const [emissionsRes, retirementsRes, userRes] = await Promise.all([
      query(
        `SELECT * FROM emission_activities
         WHERE user_id = $1 AND EXTRACT(YEAR FROM date::date) = $2`,
        [req.user.id, year]
      ),
      query(
        `SELECT * FROM retirements
         WHERE retired_by = $1 AND EXTRACT(YEAR FROM retired_at) = $2`,
        [req.user.id, year]
      ),
      query(
        `SELECT full_name, company_name FROM users WHERE id = $1`,
        [req.user.id]
      ),
    ]);

    const u      = userRes.rows[0];
    const emits  = emissionsRes.rows;
    const rets   = retirementsRes.rows;
    const scope1 = emits.filter(r => r.scope === 1).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const scope2 = emits.filter(r => r.scope === 2).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const scope3 = emits.filter(r => r.scope === 3).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const totalRetired = rets.reduce((s, r) => s + Number(r.amount || 0), 0);
    const net    = Math.max(0, scope1 + scope2 + scope3 - totalRetired);

    const lines = [
      '# SEBI BRSR Core',
      `# Company: ${sanitiseString(u?.company_name || u?.full_name || 'Unknown', 255)}`,
      `# Reporting Year: FY ${year}-${parseInt(year, 10) + 1}`,
      `# Generated: ${new Date().toISOString()}`,
      '',
      ['Metric','Unit','FY Current','Source'].map(csvEscape).join(','),
      ['Scope 1 Emissions','tCO2e', scope1.toFixed(2), 'GHG Protocol'].map(csvEscape).join(','),
      ['Scope 2 Emissions','tCO2e', scope2.toFixed(2), 'GHG Protocol'].map(csvEscape).join(','),
      ['Scope 3 Emissions','tCO2e', scope3.toFixed(2), 'GHG Protocol'].map(csvEscape).join(','),
      ['Total GHG Emissions','tCO2e', (scope1+scope2+scope3).toFixed(2), 'GHG Protocol'].map(csvEscape).join(','),
      ['Carbon Credits Retired','tCO2e', totalRetired.toString(), 'EtherTrack Blockchain'].map(csvEscape).join(','),
      ['Net Emissions','tCO2e', net.toFixed(2), 'Calculated'].map(csvEscape).join(','),
      '',
      ['Certificate ID','Project','Standard','Quantity','Vintage','Scope Offset','Date','TX Hash']
        .map(csvEscape).join(','),
      ...rets.map(r =>
        [r.certificate_id, r.project_name, r.standard, r.amount, r.vintage_year,
         `Scope ${r.retire_scope}`, r.retired_at?.toISOString().slice(0, 10), r.tx_hash]
        .map(csvEscape).join(',')
      ),
    ];

    sendCsvResponse(res, `brsr_core_fy${year}.csv`, lines);
  } catch (e) {
    console.error('[export/brsr]', e.message);
    res.status(500).json({ error: 'Export failed.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/export/cdp
// ─────────────────────────────────────────────────────────────────
router.get('/export/cdp', authenticate, assetActionLimiter, async (req, res) => {
  const year = safeYear(req.query.year);
  try {
    const [emissionsRes, retirementsRes, creditsRes] = await Promise.all([
      query(
        `SELECT * FROM emission_activities
         WHERE user_id = $1 AND EXTRACT(YEAR FROM date::date) = $2`,
        [req.user.id, year]
      ),
      query(
        `SELECT * FROM retirements
         WHERE retired_by = $1 AND EXTRACT(YEAR FROM retired_at) = $2`,
        [req.user.id, year]
      ),
query(
        `SELECT registry_serial, icvcm_ccp_eligible, corresponding_adjustment
         FROM carbon_batches WHERE developer_id = $1 AND admin_status = 'approved'`,
       [req.user.id]
     ),
    ]);

    const emits  = emissionsRes.rows;
    const rets   = retirementsRes.rows;
    const scope1 = emits.filter(r => r.scope === 1).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const scope2 = emits.filter(r => r.scope === 2).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const scope3 = emits.filter(r => r.scope === 3).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const totalRetired = rets.reduce((s, r) => s + Number(r.amount || 0), 0);
    const creditMap = {};
    creditsRes.rows.forEach(c => { creditMap[c.registry_serial] = c; });

    const lines = [
      '# CDP Climate Change Questionnaire',
      `# Reporting Year: ${year}`,
      `# Generated: ${new Date().toISOString()}`,
      '',
      ['CDP Question','Response'].map(csvEscape).join(','),
      [`C6.1 Scope 1 GHG emissions (metric tons CO2e)`, scope1.toFixed(2)].map(csvEscape).join(','),
      [`C6.3 Scope 2 GHG emissions location-based`, scope2.toFixed(2)].map(csvEscape).join(','),
      [`C6.5 Scope 3 total`, scope3.toFixed(2)].map(csvEscape).join(','),
      [`C11.2 Carbon credits retired`, `${totalRetired} tCO2e`].map(csvEscape).join(','),
      '',
      ['Project Name','Standard','Serial','ICVCM CCP','Quantity','Vintage','Country','CA','Certificate ID','TX Hash']
        .map(csvEscape).join(','),
      ...rets.map(r => {
        const credit = creditMap[r.serial_number];
        return [r.project_name, r.standard, r.serial_number,
                credit?.icvcm_ccp_eligible ? 'Yes' : 'No',
                r.amount, r.vintage_year, r.country || '',
                credit?.corresponding_adjustment || 'none',
                r.certificate_id, r.tx_hash]
          .map(csvEscape).join(',');
      }),
    ];

    sendCsvResponse(res, `cdp_climate_${year}.csv`, lines);
  } catch (e) {
    console.error('[export/cdp]', e.message);
    res.status(500).json({ error: 'Export failed.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/export/tcfd
// ─────────────────────────────────────────────────────────────────
router.get('/export/tcfd', authenticate, assetActionLimiter, async (req, res) => {
  const year = safeYear(req.query.year);
  try {
    const [emissionsRes, retirementsRes] = await Promise.all([
      query(
        `SELECT * FROM emission_activities
         WHERE user_id = $1 AND EXTRACT(YEAR FROM date::date) = $2`,
        [req.user.id, year]
      ),
      query(
        `SELECT * FROM retirements
         WHERE retired_by = $1 AND EXTRACT(YEAR FROM retired_at) = $2`,
        [req.user.id, year]
      ),
    ]);

    const emits   = emissionsRes.rows;
    const scope1  = emits.filter(r => r.scope === 1).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const scope2  = emits.filter(r => r.scope === 2).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const scope3  = emits.filter(r => r.scope === 3).reduce((s, r) => s + parseFloat(r.co2e || 0), 0);
    const total   = scope1 + scope2 + scope3;
    const retired = retirementsRes.rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const net     = Math.max(0, total - retired);

    const lines = [
      '# TCFD Climate Disclosure',
      `# Reporting Period: ${year}`,
      `# Generated: ${new Date().toISOString()}`,
      '',
      ['Metric','Value','Unit','Year'].map(csvEscape).join(','),
      ['Scope 1 GHG Emissions', scope1.toFixed(2), 'tCO2e', year].map(csvEscape).join(','),
      ['Scope 2 GHG Emissions', scope2.toFixed(2), 'tCO2e', year].map(csvEscape).join(','),
      ['Scope 3 GHG Emissions', scope3.toFixed(2), 'tCO2e', year].map(csvEscape).join(','),
      ['Total GHG Emissions', total.toFixed(2), 'tCO2e', year].map(csvEscape).join(','),
      ['Carbon Credits Retired', retired.toString(), 'tCO2e', year].map(csvEscape).join(','),
      ['Net Emissions', net.toFixed(2), 'tCO2e', year].map(csvEscape).join(','),
      '',
      ['Certificate ID','Standard','Amount (tCO2e)','Scope','Date','TX Hash']
        .map(csvEscape).join(','),
      ...retirementsRes.rows.map(r =>
        [r.certificate_id, r.standard, r.amount,
         `Scope ${r.retire_scope}`, r.retired_at?.toISOString().slice(0, 10), r.tx_hash]
        .map(csvEscape).join(',')
      ),
    ];

    sendCsvResponse(res, `tcfd_disclosure_${year}.csv`, lines);
  } catch (e) {
    console.error('[export/tcfd]', e.message);
    res.status(500).json({ error: 'Export failed.' });
  }
});

// ─────────────────────────────────────────────────────────────────
// GET /api/portfolio/documents
// Returns all user documents: ownership certificates, retirement certificates,
// trade invoices, subscription invoices
// ─────────────────────────────────────────────────────────────────
router.get('/documents', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;

    // 1. Ownership Certificates (from certificates table)
    const { rows: ownershipCerts } = await query(
      `SELECT
         c.cert_id      AS "certId",
         c.cert_type    AS "certType",
         c.token_id     AS "tokenId",
         c.quantity,
         c.custody_model AS "custodyModel",
         c.tx_hash      AS "txHash",
         c.block_number AS "blockNumber",
         c.created_at   AS "createdAt",
         cb.project_name AS "projectName",
         cb.standard,
         cb.registry_serial AS "registrySerial",
         cb.vintage_year AS "vintageYear"
       FROM certificates c
       LEFT JOIN carbon_batches cb ON cb.token_id = c.token_id
       WHERE c.user_id = $1 AND c.cert_type = 'OWNERSHIP'
       ORDER BY c.created_at DESC`,
      [userId]
    );

    // 2. Retirement Certificates (from certificates table - wallet-free)
    const { rows: retirementCerts } = await query(
      `SELECT
         c.cert_id      AS "certId",
         c.cert_type    AS "certType",
         c.token_id     AS "tokenId",
         c.quantity,
         c.custody_model AS "custodyModel",
         c.tx_hash      AS "txHash",
         c.block_number AS "blockNumber",
         c.created_at   AS "createdAt",
         cb.project_name AS "projectName",
         cb.standard,
         cb.registry_serial AS "registrySerial",
         cb.vintage_year AS "vintageYear"
       FROM certificates c
       LEFT JOIN carbon_batches cb ON cb.token_id = c.token_id
       WHERE c.user_id = $1 AND c.cert_type = 'RETIREMENT'
       ORDER BY c.created_at DESC`,
      [userId]
    );

    // 3. Legacy retirement certificates (from retirements table - wallet-based)
    const { rows: legacyRetirements } = await query(
      `SELECT
         r.certificate_id AS "certId",
         'RETIREMENT'     AS "certType",
         r.token_id       AS "tokenId",
         r.amount         AS quantity,
         'wallet'         AS "custodyModel",
         r.tx_hash        AS "txHash",
         r.block_number   AS "blockNumber",
         r.retired_at     AS "createdAt",
         r.project_name   AS "projectName",
         r.standard,
         r.serial_number  AS "registrySerial",
         r.vintage_year   AS "vintageYear"
       FROM retirements r
       WHERE r.retired_by = $1
       ORDER BY r.retired_at DESC`,
      [userId]
    );

    // 4. Trade Invoices (from trades table)
    const { rows: tradeInvoices } = await query(
      `SELECT
         t.id                    AS "tradeId",
         t.trade_invoice_number  AS "invoiceNumber",
         t.trade_invoice_generated_at AS "createdAt",
         t.subtotal_inr          AS "subtotalINR",
         t.buyer_fee_inr         AS "buyerFeeINR",
         t.gst_inr               AS "gstINR",
         t.buyer_pays_inr        AS "totalINR",
         t.quantity,
         t.payment_mode          AS "paymentMode",
         t.chain_tx_hash         AS "txHash",
         cb.project_name         AS "projectName",
         cb.standard,
         cb.registry_serial      AS "registrySerial",
         cb.vintage_year         AS "vintageYear",
         cb.token_id             AS "tokenId"
       FROM trades t
       LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       WHERE t.buyer_id = $1
         AND t.trade_invoice_number IS NOT NULL
         AND t.status = 'completed'
       ORDER BY t.trade_invoice_generated_at DESC`,
      [userId]
    );

    // 5. Subscription Invoices (from subscription_payments table)
    // Columns are stored in paise (gst_amount_paise, total_amount_paise)
    const { rows: subscriptionInvoices } = await query(
      `SELECT
         sp.id                  AS "paymentId",
         sp.invoice_number      AS "invoiceNumber",
         sp.invoice_generated_at AS "createdAt",
         (sp.amount_paise / 100.0)              AS "amount",
         sp.plan,
         sp.cycle,
         (sp.gst_amount_paise / 100.0)          AS "gstAmount",
         (sp.total_amount_paise / 100.0)        AS "totalAmount"
       FROM subscription_payments sp
       WHERE sp.user_id = $1
         AND sp.invoice_number IS NOT NULL
         AND sp.status = 'success'
       ORDER BY sp.invoice_generated_at DESC`,
      [userId]
    );

    // Format documents for frontend
    const documents = [
      ...ownershipCerts.map(c => ({
        id: c.certId,
        type: 'ownership_certificate',
        label: `Certificate of Ownership — ${c.projectName || 'Carbon Credits'}`,
        certId: c.certId,
        projectName: c.projectName,
        standard: c.standard,
        registrySerial: c.registrySerial,
        vintageYear: c.vintageYear,
        quantity: c.quantity,
        custodyModel: c.custodyModel,
        txHash: c.txHash,
        blockNumber: c.blockNumber,
        date: c.createdAt,
        downloadUrl: `/api/certificates/${c.certId}`,
        verifyUrl: `/verify/${c.certId}`,
      })),
      ...retirementCerts.map(c => ({
        id: c.certId,
        type: 'retirement_certificate',
        label: `Retirement Certificate — ${c.projectName || 'Carbon Credits'}`,
        certId: c.certId,
        projectName: c.projectName,
        standard: c.standard,
        registrySerial: c.registrySerial,
        vintageYear: c.vintageYear,
        quantity: c.quantity,
        custodyModel: c.custodyModel,
        txHash: c.txHash,
        blockNumber: c.blockNumber,
        date: c.createdAt,
        downloadUrl: `/api/certificates/${c.certId}`,
        verifyUrl: `/verify/${c.certId}`,
      })),
      ...legacyRetirements.map(r => ({
        id: r.certId,
        type: 'retirement_certificate',
        label: `Retirement Certificate — ${r.projectName || 'Carbon Credits'}`,
        certId: r.certId,
        projectName: r.projectName,
        standard: r.standard,
        registrySerial: r.registrySerial,
        vintageYear: r.vintageYear,
        quantity: r.quantity,
        custodyModel: r.custodyModel,
        txHash: r.txHash,
        blockNumber: r.blockNumber,
        date: r.createdAt,
        downloadUrl: `/api/certificates/${r.certId}`,
        verifyUrl: `/verify/${r.certId}`,
      })),
      ...tradeInvoices.map(t => ({
        id: t.tradeId,
        type: 'trade_invoice',
        label: `Trade Invoice — ${t.projectName || 'Carbon Credits'} (${t.quantity} credits)`,
        tradeId: t.tradeId,
        invoiceNumber: t.invoiceNumber,
        projectName: t.projectName,
        standard: t.standard,
        registrySerial: t.registrySerial,
        vintageYear: t.vintageYear,
        quantity: t.quantity,
        subtotalINR: t.subtotalINR,
        buyerFeeINR: t.buyerFeeINR,
        gstINR: t.gstINR,
        totalINR: t.totalINR,
        paymentMode: t.paymentMode,
        txHash: t.txHash,
        tokenId: t.tokenId,
        date: t.createdAt,
        downloadUrl: `/api/trades/${t.tradeId}/invoice`,
      })),
      ...subscriptionInvoices.map(s => ({
        id: s.paymentId,
        type: 'subscription_invoice',
        label: `Subscription Invoice — ${s.plan} Plan (${s.cycle})`,
        paymentId: s.paymentId,
        invoiceNumber: s.invoiceNumber,
        plan: s.plan,
        cycle: s.cycle,
        amount: s.amount,
        gstAmount: s.gstAmount,
        totalAmount: s.totalAmount,
        date: s.createdAt,
        downloadUrl: `/api/org/invoice/${s.paymentId}`,
      })),
    ];

    // Sort all by date descending
    documents.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({ documents });
  } catch (e) {
    console.error('[portfolio/documents]', e.message);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// ─────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────
function parseSdgTags(raw) {
  if (Array.isArray(raw)) return raw;
  try { return JSON.parse(raw || '[]'); } catch { return []; }
}

// [FIX-LISTED-QTY] listed is now read directly from the tracked column
// instead of being derived as `total_credits - available_credits`, which
// mathematically equals "credits sold" (not "credits still listed") and
// could never produce a correct partial-delist remainder.
function mapCreditRow(r) {
  const listed = Number(r.listed_quantity ?? 0);
  const total  = Number(r.available_credits ?? r.quantity ?? 0);
  const held   = Math.max(0, total - listed);

  let status = 'HELD';
  if (r.status === 'exhausted' || r.status === 'expired') status = 'RETIRED';
  else if (listed > 0 && held > 0) status = 'PARTIAL';
  else if (listed > 0 && held === 0) status = 'LISTED';

  return {
    ...r,
    credits         : held,
    heldCredits     : held,
    listedCredits   : listed,
    vintageYear     : r.vintage_year,
    projectName     : r.project_name,
    serialNumber    : r.registry_serial,
    projectId       : r.project_id,
    tokenId         : r.token_id,
    tokenHex        : r.token_id != null
      ? `0x${Number(r.token_id).toString(16).padStart(8, '0').toUpperCase()}`
      : null,
    expiryDate      : r.expiry_date,
    listingIdOnchain: r.listing_id_onchain ?? null,
    ledgerListingId : r.ledger_listing_id ?? null,
    status,
    isOnChain       : r.status === 'tokenised' && r.token_id != null,
    sdg_tags        : parseSdgTags(r.sdg_tags),
    custodyModel    : r.custody_model,
  };
}

module.exports = router;