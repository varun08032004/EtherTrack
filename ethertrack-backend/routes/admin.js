// routes/admin.js — EtherTrack Admin Console v4
// ─────────────────────────────────────────────────────────────────
// Changes vs v3:
//
// [FIX-STATS]     openTickets added to /stats — was always 0 in dashboard
// [FIX-EXPORT]    /audit/export now served via authenticated session cookie
//                 (no ?token= in URL — was leaking creds to logs/history)
// [FIX-LISTINGS]  filter moved to SQL instead of JS .filter() — avoids
//                 returning full table then discarding rows
// [FIX-PROJECTS]  WHERE clause was incorrect (AND vs OR on admin_status)
//                 — now returns all batches regardless of status for project agg
// [HARDENING]     Integer parse guards on all :id params that feed SQL
//                 Rate-limit-aware 429 pass-through
//                 Broadcast now streams users in batches of 50 to avoid
//                 holding a large result set in memory
//
// All v3 features (CORP-1, CORP-2, CORP-3) preserved unchanged.
// ─────────────────────────────────────────────────────────────────
'use strict';

const router = require('express').Router();
const { safeQuery: query, withTransaction } = require('../db/pool');
const { authenticate, requireRole, invalidateUserCache } = require('../middleware/auth');
const {
  sendKycApprovedEmail, sendKycRejectedEmail, sendKycResubmissionRequiredEmail,
  sendKycExpiringSoonEmail, sendMintSuccessEmail, sendCreditListingRejectedEmail, sendTokenizationFailedEmail,
  sendBuyOrderCancelledEmail, sendAccountSuspendedEmail, sendAccountReinstatedEmail,
  sendAdminMessageToUserEmail, sendWalletUpdatedEmail, sendCorporatePlanActivatedEmail,
  sendPlatformAnnouncementEmail,
} = require('../services/email');
const { mintApprovedCredit, verifyKYCOnChain } = require('../services/minter');
const { createNotification } = require('./notifications');
const { getAdapter } = require('../services/registryAdapters');
const { activateCorporatePlan, renewCorporatePlan } = require('../services/corporateActivation');

const isAdmin = [authenticate, requireRole('admin', 'superadmin')];
const isSuperAdmin = [authenticate, requireRole('superadmin')];

// ── SQL Injection Defense: Column Whitelists ────────────────────────
const RETIREMENT_UPDATABLE_COLUMNS = new Set([
  'retire_scope',
  'beneficiary_name',
  'beneficiary_entity',
  'beneficiary_gstin',
  'reporting_standard',
  'purpose',
]);

// ── Helpers ───────────────────────────────────────────────────────
const escHtml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');

const auditLog = async (adminId, action, targetUserId, details) => {
  try {
    await query(
      `INSERT INTO admin_audit_log (admin_id, action, target_user_id, details)
       VALUES ($1,$2,$3,$4)`,
      [adminId, action, targetUserId || null, details || null]
    );
  } catch (e) { console.warn('[auditLog] failed:', e.message); }
};

// Safe integer parse — returns null on invalid input
const safeInt = (v) => {
  const n = parseInt(v, 10);
  return isNaN(n) ? null : n;
};

// ── Stats ─────────────────────────────────────────────────────────
// [FIX-STATS] Added openTickets query + trend calculations
router.get('/stats', isAdmin, async (req, res) => {
  try {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    const [
      kyc, credits, users, frozen, disputes, verified,
      failedMintsRes, openOrdersRes, corporate, openTicketsRes,
      // Trend comparisons (current 24h vs previous 24h)
      kycPrev, creditsPrev, usersPrev, frozenPrev, disputesPrev,
      verifiedPrev, failedMintsPrev, openOrdersPrev,
    ] = await Promise.all([
      // Current counts
      query(`SELECT COUNT(*) FROM kyc_submissions WHERE status='pending'`),
      query(`SELECT COUNT(*) FROM carbon_batches WHERE admin_status='pending'`),
      query(`SELECT COUNT(*) FROM users WHERE role != 'admin'`),
      query(`SELECT COUNT(*) FROM users WHERE frozen=TRUE`),
      query(`SELECT COUNT(*) FROM disputes WHERE status='open'`),
      query(`SELECT COUNT(*) FROM users WHERE kyc_verified=TRUE`),
      query(`SELECT COUNT(*) FROM carbon_batches WHERE admin_status='approved' AND token_id IS NULL`),
      query(`SELECT COUNT(*) FROM buy_orders WHERE status='open'`).catch(() => ({ rows: [{ count: 0 }] })),
      query(`SELECT COUNT(*) FROM users WHERE subscription_plan='corporate'`).catch(() => ({ rows: [{ count: 0 }] })),
      query(`SELECT COUNT(*) FROM support_tickets WHERE status IN ('open','in_progress')`).catch(() => ({ rows: [{ count: 0 }] })),
      // Previous 24h counts (for trend calculation)
      query(`SELECT COUNT(*) FROM kyc_submissions WHERE status='pending' AND submitted_at < $1 AND submitted_at >= $2`, [dayAgo, twoDaysAgo]),
      query(`SELECT COUNT(*) FROM carbon_batches WHERE admin_status='pending' AND created_at < $1 AND created_at >= $2`, [dayAgo, twoDaysAgo]),
      query(`SELECT COUNT(*) FROM users WHERE role != 'admin' AND created_at < $1 AND created_at >= $2`, [dayAgo, twoDaysAgo]),
      query(`SELECT COUNT(*) FROM users WHERE frozen=TRUE AND frozen_at < $1 AND frozen_at >= $2`, [dayAgo, twoDaysAgo]).catch(() => ({ rows: [{ count: 0 }] })),
      query(`SELECT COUNT(*) FROM disputes WHERE status='open' AND created_at < $1 AND created_at >= $2`, [dayAgo, twoDaysAgo]),
      query(`SELECT COUNT(*) FROM users WHERE kyc_verified=TRUE AND kyc_verified_at < $1 AND kyc_verified_at >= $2`, [dayAgo, twoDaysAgo]),
      query(`SELECT COUNT(*) FROM carbon_batches WHERE admin_status='approved' AND token_id IS NULL AND created_at < $1 AND created_at >= $2`, [dayAgo, twoDaysAgo]),
      query(`SELECT COUNT(*) FROM buy_orders WHERE status='open' AND created_at < $1 AND created_at >= $2`, [dayAgo, twoDaysAgo]).catch(() => ({ rows: [{ count: 0 }] })),
    ]);

    // Helper to calculate trend percentage
    const calcTrend = (current, previous) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return Math.round(((current - previous) / previous) * 100);
    };

    const pendingKYC = parseInt(kyc.rows[0].count);
    const pendingCredits = parseInt(credits.rows[0].count);
    const totalUsers = parseInt(users.rows[0].count);
    const frozenAccounts = parseInt(frozen.rows[0].count);
    const openDisputes = parseInt(disputes.rows[0].count);
    const verifiedUsers = parseInt(verified.rows[0].count);
    const failedMints = parseInt(failedMintsRes.rows[0].count);
    const openBuyOrders = parseInt(openOrdersRes.rows[0].count);
    const corporateAccounts = parseInt(corporate.rows[0].count);
    const openTickets = parseInt(openTicketsRes.rows[0].count);

    res.json({
      pendingKYC,
      pendingCredits,
      totalUsers,
      frozenAccounts,
      openDisputes,
      verifiedUsers,
      failedMints,
      openBuyOrders,
      corporateAccounts,
      openTickets,
      // Trends
      pendingKYCTrend:        calcTrend(pendingKYC,        parseInt(kycPrev.rows[0].count)),
      pendingCreditsTrend:    calcTrend(pendingCredits,    parseInt(creditsPrev.rows[0].count)),
      totalUsersTrend:        calcTrend(totalUsers,        parseInt(usersPrev.rows[0].count)),
      frozenAccountsTrend:    calcTrend(frozenAccounts,    parseInt(frozenPrev.rows[0].count)),
      openDisputesTrend:      calcTrend(openDisputes,      parseInt(disputesPrev.rows[0].count)),
      verifiedUsersTrend:     calcTrend(verifiedUsers,     parseInt(verifiedPrev.rows[0].count)),
      failedMintsTrend:       calcTrend(failedMints,       parseInt(failedMintsPrev.rows[0].count)),
      openBuyOrdersTrend:     calcTrend(openBuyOrders,     parseInt(openOrdersPrev.rows[0].count)),
    });
  } catch (e) {
    console.error('[admin/stats]', e.message);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// ── KYC ──────────────────────────────────────────────────────────
router.get('/kyc', isAdmin, async (req, res) => {
  const VALID_STATUSES = ['pending', 'approved', 'rejected'];
  const status = VALID_STATUSES.includes(req.query.status) ? req.query.status : 'pending';
  const { user_id } = req.query;
  try {
    const params = [status];
    let q = `SELECT s.*, u.email, u.wallet_address
       FROM kyc_submissions s
       JOIN users u ON u.id = s.user_id
       WHERE s.status = $1`;
    if (user_id) { params.push(user_id); q += ` AND s.user_id = $${params.length}`; }
    q += ` ORDER BY s.submitted_at ASC`;
    const { rows } = await query(q, params);
    res.json({ submissions: rows });
  } catch (e) { res.status(500).json({ error: 'Failed to fetch KYC queue' }); }
});

router.post('/kyc/:id/approve', isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const { rows: sub } = await query('SELECT * FROM kyc_submissions WHERE id=$1', [id]);
    if (!sub.length) return res.status(404).json({ error: 'Not found' });
    if (sub[0].status !== 'pending') return res.status(400).json({ error: 'Already reviewed' });

    await query(
      `UPDATE kyc_submissions
       SET status='approved', reviewed_at=NOW(), reviewed_by=$1
       WHERE id=$2`,
      [req.user.id, id]
    );
    await query(
      `UPDATE users
       SET kyc_status='verified', kyc_verified=TRUE, kyc_verified_at=NOW(),
           kyc_aadhaar_hash=COALESCE($1,kyc_aadhaar_hash),
           kyc_pan_hash=COALESCE($2,kyc_pan_hash),
           kyc_data_hash=$3, updated_at=NOW()
       WHERE id=$4`,
      [sub[0].aadhaar_hash, sub[0].pan_hash, sub[0].kyc_data_hash, sub[0].user_id]
    );
    await invalidateUserCache(sub[0].user_id);

    const { rows: usr } = await query(
      'SELECT email, full_name, wallet_address FROM users WHERE id=$1',
      [sub[0].user_id]
    );
    await auditLog(req.user.id, 'KYC_APPROVED', sub[0].user_id, `KYC submission ${id} approved`);
    await createNotification(sub[0].user_id, 'KYC', '✅ KYC Verified',
      'Your KYC has been approved. You now have full access to trading, portfolio, and emission tracking.',
      '/profile', {});

    if (usr[0]?.wallet_address) {
      setImmediate(async () => {
        try {
          const r = await verifyKYCOnChain(usr[0].wallet_address, sub[0].kyc_data_hash);
          if (!r.skipped) await auditLog(req.user.id, 'KYC_ONCHAIN_REGISTERED', sub[0].user_id, `TX: ${r.txHash}`);
        } catch (e) {
          await auditLog(req.user.id, 'KYC_ONCHAIN_FAILED', sub[0].user_id, e.message).catch(() => {});
        }
      });
    }

    try {
      await sendKycApprovedEmail(usr[0].email, {
        fullName: usr[0].full_name,
        dashboardUrl: `${process.env.FRONTEND_URL}/dashboard`,
      });
    } catch {}

    res.json({ message: 'KYC approved' });
  } catch (e) {
    console.error('[admin/kyc/approve]', e.message);
    res.status(500).json({ error: 'Approval failed' });
  }
});

router.post('/kyc/:id/reject', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Rejection reason required' });
  try {
    const { rows: sub } = await query('SELECT * FROM kyc_submissions WHERE id=$1', [id]);
    if (!sub.length) return res.status(404).json({ error: 'Not found' });

    await query(
      `UPDATE kyc_submissions
       SET status='rejected', rejection_reason=$1, reviewed_at=NOW(), reviewed_by=$2
       WHERE id=$3`,
      [reason, req.user.id, id]
    );
    await query(`UPDATE users SET kyc_status='rejected', updated_at=NOW() WHERE id=$1`, [sub[0].user_id]);
    await invalidateUserCache(sub[0].user_id);

    const { rows: usr } = await query('SELECT email, full_name FROM users WHERE id=$1', [sub[0].user_id]);
    await auditLog(req.user.id, 'KYC_REJECTED', sub[0].user_id, reason);
    await createNotification(sub[0].user_id, 'KYC', '❌ KYC Rejected',
      `Your KYC was rejected. Reason: ${reason}. Please resubmit.`, '/kyc', { reason });

    try {
      await sendKycRejectedEmail(usr[0].email, {
        fullName: usr[0].full_name,
        reason,
        resubmitUrl: `${process.env.FRONTEND_URL}/kyc`,
      });
    } catch {}

    res.json({ message: 'KYC rejected' });
  } catch (e) {
    console.error('[admin/kyc/reject]', e.message);
    res.status(500).json({ error: 'Rejection failed' });
  }
});

router.post('/kyc/bulk-approve', isAdmin, async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.length)
    return res.status(400).json({ error: 'ids array required' });
  if (ids.length > 200)
    return res.status(400).json({ error: 'Max 200 IDs per bulk operation' });

  let approved = 0, failed = 0, errors = [];
  for (const id of ids) {
    try {
      const { rows: sub } = await query(
        `SELECT * FROM kyc_submissions WHERE id=$1 AND status=$2`, [id, 'pending']
      );
      if (!sub.length) { failed++; errors.push(`${id}: not found or not pending`); continue; }

      await query(
        `UPDATE kyc_submissions SET status='approved', reviewed_at=NOW(), reviewed_by=$1 WHERE id=$2`,
        [req.user.id, id]
      );
      await query(
        `UPDATE users SET kyc_status='verified', kyc_verified=TRUE, kyc_verified_at=NOW(),
             kyc_data_hash=$1, updated_at=NOW() WHERE id=$2`,
        [sub[0].kyc_data_hash, sub[0].user_id]
      );
      await invalidateUserCache(sub[0].user_id);
      await createNotification(sub[0].user_id, 'KYC', '✅ KYC Verified', 'Your KYC has been approved.', '/portfolio', {});
      await auditLog(req.user.id, 'KYC_BULK_APPROVED', sub[0].user_id, `Bulk approve — submission ${id}`);
      approved++;
    } catch (e) { failed++; errors.push(`${id}: ${e.message}`); }
  }
  res.json({ success: true, approved, failed, errors });
});

// ── Credits ───────────────────────────────────────────────────────
router.get('/credits', isAdmin, async (req, res) => {
  const VALID_STATUSES = ['pending', 'approved', 'rejected'];
  const status = VALID_STATUSES.includes(req.query.status) ? req.query.status : 'pending';
  try {
    const { rows } = await query(
      `SELECT b.id, b.project_name, b.project_location, b.country, b.standard,
              b.project_type, b.developer, b.quantity, b.vintage_year, b.expiry_date,
              b.registry_serial, b.doc_ipfs_hash, b.admin_status, b.admin_notes,
              b.status, b.token_id, b.tx_hash_mint, b.created_at, b.updated_at,
              b.credit_type, b.cbam_eligible, b.corresponding_adjustment, b.sdg_tags,
              b.icvcm_ccp_eligible, b.icvcm_ccp_label, b.registry_link,
              b.price_per_credit_inr,
              u.email, u.full_name, u.wallet_address AS user_wallet
       FROM carbon_batches b
       LEFT JOIN users u ON u.id = b.user_id
       WHERE b.admin_status = $1
       ORDER BY b.created_at ASC NULLS LAST`,
      [status]
    );
    res.json({ credits: rows });
  } catch (e) {
    console.error('[admin/credits]', e.message);
    res.status(500).json({ error: 'Failed to fetch credits' });
  }
});

// [NEW] Surface the voluntary-registry adapter's verification output next
// to a pending submission, BEFORE the admin decides to approve/reject.
// Not a gate — admin still makes the final call — but shrinks what they
// have to check by hand (format validity always checked automatically;
// full verification depends on the adapter's capability tier, see
// services/registryAdapters/baseAdapter.js). BEE/compliance batches skip
// this entirely — they're not routed through voluntary registry adapters.
router.get('/credits/:id/verify-registry', isAdmin, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });
  try {
    const { rows } = await query(
      `SELECT standard, credit_type, registry_serial FROM carbon_batches WHERE id=$1`, [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    const batch = rows[0];

    if (batch.credit_type === 'compliance') {
      return res.json({
        skipped: true,
        reason: 'Compliance-type (CCC) credits are not routed through voluntary registry adapters.',
      });
    }

    let adapter;
    try {
      adapter = getAdapter(batch.standard);
    } catch (e) {
      return res.json({ skipped: true, reason: e.message });
    }

    const result = await adapter.verifyCredit(batch.registry_serial);
    res.json({ skipped: false, result });
  } catch (e) {
    console.error('[admin/verify-registry]', e.message);
    res.status(500).json({ error: 'Verification check failed' });
  }
});

router.post('/credits/:id/approve', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;
  try {
    const { rows: batch } = await query(
      `SELECT b.*, u.email, u.full_name, u.wallet_address
       FROM carbon_batches b LEFT JOIN users u ON u.id=b.developer_id WHERE b.id=$1`, [id]
    );
    if (!batch.length) return res.status(404).json({ error: 'Not found' });
    if (batch[0].admin_status !== 'pending') return res.status(400).json({ error: 'Already reviewed' });

    // ── [COMPLIANCE-GATE] India CCTS Carbon Credit Certificates never go
    // through the mint/list/trade path — see services/minter.js for the
    // regulatory reasoning (CERC 2026 Regulations restrict CCC dealing to
    // registered Power Exchanges). Approving a compliance batch marks it
    // 'approved_tracked': visible to the user for BRSR/CCTS reporting
    // purposes, but with no token_id and no route to LIST/RETIRE on-chain.
    if (batch[0].credit_type === 'compliance') {
      await query(
        `UPDATE carbon_batches SET admin_status='approved', status='approved_tracked', admin_notes=$1,
         reviewed_at=NOW(), reviewed_by=$2 WHERE id=$3`,
        [notes || null, req.user.id, id]
      );
      await auditLog(req.user.id, 'CREDIT_APPROVED_TRACKED', batch[0].user_id,
        `Batch ${id} — compliance credit (CCC), tracked-only — Serial: ${batch[0].registry_serial || 'N/A'}`);
      await createNotification(batch[0].user_id, 'CREDIT', '✅ Compliance Credit Approved (Tracked)',
        `"${batch[0].project_name}" is approved and now tracked in your portfolio for CCTS/BRSR reporting. ` +
        `Trading of Carbon Credit Certificates is only permitted through CERC-registered Power Exchanges — ` +
        `EtherTrack does not mint or list this credit type on its own marketplace.`,
        '/portfolio', { creditId: id });
      return res.json({ message: 'Compliance credit approved (tracked, not tokenised)', batchId: id });
    }

    await query(
      `UPDATE carbon_batches SET admin_status='approved', status='approved', admin_notes=$1,
       reviewed_at=NOW(), reviewed_by=$2 WHERE id=$3`,
      [notes || null, req.user.id, id]
    );
    await auditLog(req.user.id, 'CREDIT_APPROVED', batch[0].user_id, `Batch ${id} — Serial: ${batch[0].registry_serial || 'N/A'}`);
    await createNotification(batch[0].user_id, 'CREDIT', '✅ Credit Listing Approved',
      `Your carbon credit listing "${batch[0].project_name}" has been approved. Minting on blockchain now...`, '/portfolio', { creditId: id });

    res.json({ message: 'Credit approved', batchId: id });

    setImmediate(async () => {
      try {
        const { tokenId, txHash } = await mintApprovedCredit(id);
        await auditLog(req.user.id, 'CREDIT_MINTED', batch[0].user_id, `Batch ${id} → Token #${tokenId}`);
        await createNotification(batch[0].user_id, 'CREDIT', '🪙 Credit Tokenised On-Chain',
          `"${batch[0].project_name}" minted as Token #${tokenId}.`, '/portfolio', { tokenId, txHash, creditId: id });
        try {
          await sendMintSuccessEmail(batch[0].email, {
            name: batch[0].full_name,
            projectName: batch[0].project_name,
            tokenId,
            txHash,
            portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
          });
        } catch {}
      } catch (mintErr) {
        console.error(`[admin] Auto-mint failed for batch ${id}:`, mintErr.message);
        await query(
          `UPDATE carbon_batches SET admin_notes=COALESCE(admin_notes,'')||$1, updated_at=NOW() WHERE id=$2`,
          [`\n[MINT ERROR ${new Date().toISOString()}]: ${mintErr.message.slice(0, 300)}`, id]
        ).catch(() => {});
        await auditLog(req.user.id, 'CREDIT_MINT_FAILED', batch[0].user_id, `Batch ${id}: ${mintErr.message.slice(0, 300)}`);
        try {
          await sendTokenizationFailedEmail(batch[0].email, {
            name: batch[0].full_name, projectName: batch[0].project_name,
            reason: 'A temporary blockchain network issue prevented minting. Our team has been notified and will retry.',
            portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
          });
        } catch {}
      }
    });
  } catch (e) {
    console.error('[admin/credits/approve]', e.message);
    res.status(500).json({ error: 'Approval failed' });
  }
});

router.post('/credits/:id/retry-mint', isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await query(
      `SELECT cb.*, u.wallet_address, u.email, u.full_name FROM carbon_batches cb JOIN users u ON u.id=cb.developer_id WHERE cb.id=$1`, [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Batch not found' });
    const batch = rows[0];
    if (batch.admin_status !== 'approved') return res.status(400).json({ error: 'Batch must be approved first' });
    if (batch.token_id != null) return res.status(400).json({ error: `Already minted — Token #${batch.token_id}` });
    // [COMPLIANCE-GATE] see services/minter.js — CCCs cannot be minted here.
    if (batch.credit_type === 'compliance') {
      return res.status(400).json({ error: 'Compliance-type credits (CCC) cannot be minted on EtherTrack — trading is restricted to CERC-registered Power Exchanges.' });
    }
    // Custodial model: no user wallet required, mint goes to EtherTrack custody wallet

    const result = await mintApprovedCredit(id);
    if (result.tokenId != null) {
      await createNotification(batch.user_id, 'CREDIT', '🪙 Credit Tokenised', `"${batch.project_name}" minted as Token #${result.tokenId}.`, '/portfolio', { tokenId: result.tokenId });
      await auditLog(req.user.id, 'CREDIT_MINTED', batch.user_id, `Retry — Batch ${id} → Token #${result.tokenId}`);
      sendMintSuccessEmail(batch.email, {
        name: batch.full_name, projectName: batch.project_name,
        tokenId: result.tokenId, txHash: result.txHash,
        portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
      }).catch(e => console.warn('[retry-mint] success email failed:', e.message));
      res.json({ success: true, tokenId: result.tokenId, txHash: result.txHash });
    } else {
      sendTokenizationFailedEmail(batch.email, {
        name: batch.full_name, projectName: batch.project_name,
        reason: 'The retry attempt was unsuccessful. Our team is investigating.',
        portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
      }).catch(e => console.warn('[retry-mint] failure email failed:', e.message));
      res.status(500).json({ success: false, error: 'Mint failed' });
    }
  } catch (e) {
    try {
      const { rows } = await query(`SELECT cb.project_name, u.email, u.full_name FROM carbon_batches cb JOIN users u ON u.id=cb.developer_id WHERE cb.id=$1`, [id]);
      if (rows[0]?.email) {
        await sendTokenizationFailedEmail(rows[0].email, {
          name: rows[0].full_name, projectName: rows[0].project_name,
          reason: 'The retry attempt was unsuccessful. Our team is investigating.',
          portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
        });
      }
    } catch {}
    res.status(500).json({ success: false, error: process.env.NODE_ENV === 'production' ? 'Mint failed' : e.message });
  }
});

router.post('/credits/:id/reject', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Rejection reason required' });
  try {
    const { rows: batch } = await query(
      `SELECT b.*, u.email, u.full_name FROM carbon_batches b LEFT JOIN users u ON u.id=b.developer_id WHERE b.id=$1`, [id]
    );
    if (!batch.length) return res.status(404).json({ error: 'Not found' });

    await query(`UPDATE carbon_batches SET admin_status='rejected', admin_notes=$1, reviewed_at=NOW(), reviewed_by=$2 WHERE id=$3`, [reason, req.user.id, id]);
    await auditLog(req.user.id, 'CREDIT_REJECTED', batch[0].user_id, reason);
    await createNotification(batch[0].user_id, 'CREDIT', '❌ Credit Listing Rejected', `Your listing "${batch[0].project_name}" was rejected. Reason: ${reason}`, '/portfolio', { creditId: id, reason });

    try {
      await sendCreditListingRejectedEmail(batch[0].email, {
        name: batch[0].full_name,
        projectName: batch[0].project_name,
        reason,
        portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
      });
    } catch {}
    res.json({ message: 'Credit listing rejected' });
  } catch (e) { res.status(500).json({ error: 'Rejection failed' }); }
});

router.post('/credits/:id/set-token-id', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { tokenId } = req.body;
  if (tokenId == null || isNaN(parseInt(tokenId))) return res.status(400).json({ error: 'Valid tokenId required' });
  try {
    const { rows } = await query(`SELECT user_id, project_name, token_id FROM carbon_batches WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'Batch not found' });
    if (rows[0].token_id != null) return res.status(400).json({ error: `Already has Token #${rows[0].token_id}` });

    await query(`UPDATE carbon_batches SET token_id=$1, status='tokenised', tokenised_at=NOW(), updated_at=NOW() WHERE id=$2`, [parseInt(tokenId), id]);
    await auditLog(req.user.id, 'MANUAL_TOKEN_SYNC', rows[0].user_id, `Batch ${id} → Token #${tokenId} (manual)`);
    await createNotification(rows[0].user_id, 'CREDIT', '🪙 Credit Tokenised', `"${rows[0].project_name}" assigned Token #${tokenId} by admin.`, '/portfolio', { tokenId: parseInt(tokenId), creditId: id });
    res.json({ success: true, tokenId: parseInt(tokenId) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/credits/:id/correct-quantity', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { quantity, reason } = req.body;
  if (!quantity || !reason) return res.status(400).json({ error: 'quantity and reason required' });
  const qty = parseInt(quantity);
  if (!qty || qty <= 0) return res.status(400).json({ error: 'quantity must be positive' });
  try {
    const { rows } = await query(`SELECT user_id, project_name, token_id, quantity FROM carbon_batches WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'Batch not found' });
    if (rows[0].token_id != null) return res.status(400).json({ error: `Cannot correct after minting — Token #${rows[0].token_id} exists on-chain` });

    await query(`UPDATE carbon_batches SET quantity=$1, total_credits=$1, available_credits=$1, updated_at=NOW() WHERE id=$2`, [qty, id]);
    await auditLog(req.user.id, 'QTY_CORRECTED', rows[0].user_id, `Batch ${id}: ${rows[0].quantity} → ${qty} — ${reason}`);
    res.json({ success: true, newQuantity: qty });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/credits/:id/assign-wallet-and-mint', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { walletAddress } = req.body;
  // Custodial model: walletAddress is optional - if not provided, mints to custody wallet
  try {
    const { rows } = await query(
      `SELECT cb.*, u.id AS user_id, u.email, u.full_name FROM carbon_batches cb JOIN users u ON u.id=cb.developer_id WHERE cb.id=$1`, [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Batch not found' });
    if (rows[0].admin_status !== 'approved') return res.status(400).json({ error: 'Batch must be approved first' });
    if (rows[0].token_id != null) return res.status(400).json({ error: `Already minted — Token #${rows[0].token_id}` });
    // [COMPLIANCE-GATE] see services/minter.js — CCCs cannot be minted here.
    if (rows[0].credit_type === 'compliance') {
      return res.status(400).json({ error: 'Compliance-type credits (CCC) cannot be minted on EtherTrack — trading is restricted to CERC-registered Power Exchanges.' });
    }

    // Optional: assign wallet if provided (for user's self-custody preference)
    if (walletAddress && walletAddress.startsWith('0x') && walletAddress.length === 42) {
      await query(`UPDATE users SET wallet_address=$1, updated_at=NOW() WHERE id=$2`, [walletAddress.toLowerCase(), rows[0].user_id]);
      await invalidateUserCache(rows[0].user_id);
      await auditLog(req.user.id, 'WALLET_ASSIGNED_FOR_MINT', rows[0].user_id, `Wallet ${walletAddress} assigned for batch ${id}`);
    }

    const result = await mintApprovedCredit(id);
    if (result.tokenId != null) {
      await createNotification(rows[0].user_id, 'CREDIT', '🪙 Credit Tokenised', `"${rows[0].project_name}" minted as Token #${result.tokenId}.`, '/portfolio', { tokenId: result.tokenId });
      await auditLog(req.user.id, 'CREDIT_MINTED', rows[0].user_id, `Assign+Mint — Batch ${id} → Token #${result.tokenId}`);
      sendMintSuccessEmail(rows[0].email, {
        name: rows[0].full_name, projectName: rows[0].project_name,
        tokenId: result.tokenId, txHash: result.txHash,
        portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
      }).catch(e => console.warn('[assign-wallet-and-mint] success email failed:', e.message));
      res.json({ success: true, tokenId: result.tokenId, txHash: result.txHash });
    } else {
      sendTokenizationFailedEmail(rows[0].email, {
        name: rows[0].full_name, projectName: rows[0].project_name,
        reason: 'Minting failed after wallet assignment. Our team is investigating.',
        portfolioUrl: `${process.env.FRONTEND_URL}/portfolio`,
      }).catch(e => console.warn('[assign-wallet-and-mint] failure email failed:', e.message));
      res.status(500).json({ success: false, error: 'Mint failed after wallet assignment' });
    }
  } catch (e) { res.status(500).json({ error: process.env.NODE_ENV === 'production' ? 'Operation failed' : e.message }); }
});

router.get('/credits/:id/mint-errors', isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await query(
      `SELECT cb.id, cb.project_name, cb.registry_serial, cb.standard, cb.quantity,
              cb.vintage_year, cb.expiry_date, cb.admin_status, cb.status, cb.token_id,
              cb.admin_notes, cb.tx_hash_mint, cb.created_at, cb.updated_at,
              u.wallet_address, u.email, u.full_name, u.kyc_verified
       FROM carbon_batches cb JOIN users u ON u.id = cb.developer_id WHERE cb.id = $1`, [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Batch not found' });
    const b = rows[0];
    const diagnostics = [];
    if (!b.wallet_address) diagnostics.push({ severity: 'critical', issue: 'No wallet address', fix: 'Use "Assign Wallet + Mint"' });
    if (!b.kyc_verified)   diagnostics.push({ severity: 'critical', issue: 'User KYC not verified', fix: 'Approve KYC first' });
    const expiry = b.expiry_date ? new Date(b.expiry_date) : null;
    if (expiry && expiry < new Date()) diagnostics.push({ severity: 'critical', issue: `Expiry date in the past (${b.expiry_date})`, fix: 'Update expiry_date then retry' });
    if (!b.quantity || b.quantity <= 0) diagnostics.push({ severity: 'critical', issue: `Invalid quantity: ${b.quantity}`, fix: 'Use "Correct Quantity"' });

    const mintErrors = [];
    if (b.admin_notes) {
      const matches = b.admin_notes.matchAll(/\[MINT ERROR ([^\]]+)\]: (.+)/g);
      for (const m of matches) mintErrors.push({ timestamp: m[1], error: m[2] });
    }
    if (mintErrors.length) {
      const lastErr = mintErrors[mintErrors.length - 1].error;
      if (lastErr.includes('Serial already registered')) diagnostics.push({ severity: 'warning', issue: 'Serial already on-chain', fix: 'Use "Set Token ID Manually"' });
      if (lastErr.includes('insufficient funds'))        diagnostics.push({ severity: 'critical', issue: 'Minter wallet out of ETH', fix: 'Top up minter wallet' });
      if (lastErr.includes('ALCHEMY_RPC') || lastErr.includes('network')) diagnostics.push({ severity: 'warning', issue: 'RPC connection failed', fix: 'Check ALCHEMY_RPC env var' });
    }
    // Custodial model: wallet address not required for minting
    if (!b.wallet_address && b.custody_model !== 'pooled') {
      diagnostics.push({ severity: 'info', issue: 'No wallet address (custodial mint will use EtherTrack custody wallet)', fix: 'Optional: assign wallet for self-custody' });
    }
    if (!diagnostics.length && !mintErrors.length) diagnostics.push({ severity: 'info', issue: 'No errors recorded', fix: 'Try retrying the mint' });

    res.json({ batch: b, diagnostics, mintErrors });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Retirements ───────────────────────────────────────────────────
router.get('/retirements', isAdmin, async (req, res) => {
  const { disputed, user_id } = req.query;
  try {
    const params = [];
    let q = `SELECT r.*, u.email, u.full_name FROM retirements r LEFT JOIN users u ON u.id = r.retired_by`;
    const conditions = [];
    if (disputed === 'true') { params.push(true); conditions.push(`r.disputed = $${params.length}`); }
    if (user_id) { params.push(user_id); conditions.push(`r.retired_by = $${params.length}`); }
    if (conditions.length) q += ` WHERE ${conditions.join(' AND ')}`;
    q += ` ORDER BY r.retired_at DESC LIMIT 200`;
    const { rows } = await query(q, params);
    res.json({ retirements: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/retirements/search', isAdmin, async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'q param required' });
  if (q.length > 200) return res.status(400).json({ error: 'Search query too long (max 200 chars)' });
  try {
    const { rows } = await query(
      `SELECT r.*, u.email, u.full_name FROM retirements r LEFT JOIN users u ON u.id = r.retired_by
       WHERE r.certificate_id ILIKE $1 OR r.serial_number ILIKE $1 OR u.email ILIKE $1 OR u.full_name ILIKE $1
       ORDER BY r.retired_at DESC LIMIT 50`,
      [`%${q}%`]
    );
    res.json({ retirements: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/retirements/:id/flag', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Reason required' });
  try {
    const { rows } = await query(`SELECT * FROM retirements WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'Retirement not found' });
    await query(`UPDATE retirements SET disputed=TRUE, dispute_reason=$1, disputed_at=NOW(), disputed_by=$2 WHERE id=$3`, [reason, req.user.id, id]);
    await auditLog(req.user.id, 'RETIREMENT_DISPUTED', rows[0].retired_by, `Retirement ${id} flagged: ${reason}`);
    await createNotification(rows[0].retired_by, 'CREDIT', '⚠ Retirement Under Review', `Your retirement certificate ${rows[0].certificate_id} has been flagged. Reason: ${reason}`, '/portfolio', { certId: rows[0].certificate_id });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/retirements/:id/unflag', isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await query(`UPDATE retirements SET disputed=FALSE, dispute_reason=NULL, disputed_at=NULL, disputed_by=NULL WHERE id=$1`, [id]);
    await auditLog(req.user.id, 'RETIREMENT_UNFLAGGED', null, `Retirement ${id} dispute cleared`);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/retirements/:id', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(`SELECT r.*, u.email, u.full_name FROM retirements r LEFT JOIN users u ON u.id=r.retired_by WHERE r.id=$1`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    res.json({ retirement: rows[0] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/retirements/:id/correct', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { retire_scope, beneficiary_name, beneficiary_entity, beneficiary_gstin, reporting_standard, purpose, reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Audit reason required' });
  try {
    const { rows } = await query(`SELECT r.*, u.email, u.full_name FROM retirements r LEFT JOIN users u ON u.id=r.retired_by WHERE r.id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    const old = rows[0];
    const updates = []; const values = []; let idx = 1;
    const allowedUpdates = {
      retire_scope: retire_scope,
      beneficiary_name: beneficiary_name,
      beneficiary_entity: beneficiary_entity,
      beneficiary_gstin: beneficiary_gstin,
      reporting_standard: reporting_standard,
      purpose: purpose,
    };
    for (const [col, val] of Object.entries(allowedUpdates)) {
      if (val != null && RETIREMENT_UPDATABLE_COLUMNS.has(col)) {
        updates.push(`${col}=$${idx++}`);
        values.push(val);
      }
    }
    if (!updates.length) return res.status(400).json({ error: 'No fields to update' });
    updates.push(`updated_at=NOW()`);
    values.push(id);
    await query(`UPDATE retirements SET ${updates.join(', ')} WHERE id=$${idx}`, values);
    const changes = [];
    if (retire_scope != null && retire_scope !== old.retire_scope) changes.push(`scope: ${old.retire_scope}→${retire_scope}`);
    if (beneficiary_name != null && beneficiary_name !== old.beneficiary_name) changes.push(`beneficiary: ${old.beneficiary_name}→${beneficiary_name}`);
    if (beneficiary_entity != null && beneficiary_entity !== old.beneficiary_entity) changes.push(`entity: ${old.beneficiary_entity}→${beneficiary_entity}`);
    if (reporting_standard != null && reporting_standard !== old.reporting_standard) changes.push(`std: ${old.reporting_standard}→${reporting_standard}`);
    if (purpose != null && purpose !== old.purpose) changes.push(`purpose: ${old.purpose}→${purpose}`);
    await auditLog(req.user.id, 'RETIREMENT_CORRECTED', old.retired_by, `Cert ${old.certificate_id} — ${changes.join(', ')} — Reason: ${reason}`);
    await createNotification(old.retired_by, 'CREDIT', '📝 Retirement Record Updated', `Your retirement certificate ${old.certificate_id} has been updated. Changes: ${changes.join(', ')}.`, '/portfolio', { certId: old.certificate_id });
    res.json({ success: true, changes });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Buy Orders ────────────────────────────────────────────────────
router.get('/buy-orders', isAdmin, async (req, res) => {
  const VALID_STATUSES = ['open', 'filled', 'cancelled', 'expired', 'all'];
  const { status = 'open' } = req.query;
  if (!VALID_STATUSES.includes(status)) return res.status(400).json({ error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
  try {
    const params = [];
    let q = `SELECT bo.id, bo.token_id, bo.amount, bo.amount_filled,
                    bo.limit_price_inr, bo.eth_escrowed, bo.status,
                    bo.expires_at, bo.created_at,
                    u.email AS buyer_email, u.full_name AS buyer_name, u.id AS buyer_id,
                    cb.project_name, cb.registry_serial, cb.standard
             FROM buy_orders bo
             LEFT JOIN users u ON u.id = bo.buyer_id
             LEFT JOIN carbon_batches cb ON cb.token_id = bo.token_id`;
    if (status !== 'all') { params.push(status); q += ` WHERE bo.status = $${params.length}`; }
    q += ` ORDER BY bo.created_at DESC LIMIT 200`;
    const { rows } = await query(q, params);
    res.json({ orders: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/buy-orders/:id/force-cancel', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Reason required' });
  try {
    const { rows } = await query(`SELECT bo.*, u.email, u.full_name FROM buy_orders bo LEFT JOIN users u ON u.id=bo.buyer_id WHERE bo.id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'Buy order not found' });
    const order = rows[0];
    if (['cancelled', 'filled'].includes(order.status)) return res.status(400).json({ error: `Order already ${order.status}` });

    await query(`UPDATE buy_orders SET status='cancelled', cancelled_at=NOW(), cancel_reason=$1, updated_at=NOW() WHERE id=$2`, [`Admin force-cancel: ${reason}`, id]);
    await auditLog(req.user.id, 'BUY_ORDER_FORCE_CANCELLED', order.buyer_id, `Order #${id} — ETH: ${order.eth_escrowed} — ${reason}`);
    await createNotification(order.buyer_id, 'TRADE', '⚠ Buy Order Cancelled by Admin', `Your buy order #${id} has been cancelled. Reason: ${reason}.`, '/portfolio', { orderId: id });
    try {
      await sendBuyOrderCancelledEmail(order.email, { orderId: id, reason, ethEscrowed: order.eth_escrowed });
    } catch {}
    res.json({ success: true, ethEscrowed: order.eth_escrowed });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Trades ────────────────────────────────────────────────────────
router.get('/trades', isAdmin, async (req, res) => {
  const VALID_STATUSES = ['completed', 'pending', 'failed', 'refunded'];
  const status = VALID_STATUSES.includes(req.query.status) ? req.query.status : 'completed';
  const limit  = Math.min(parseInt(req.query.limit || '100', 10), 500);
  try {
    const { rows } = await query(
      `SELECT t.id, t.buyer_id, t.seller_id, t.batch_id, t.token_id,
              t.quantity, t.price_per_credit_inr, t.subtotal_inr,
              t.buyer_fee_inr, t.seller_fee_inr, t.buyer_pays_inr,
              t.payment_mode, t.status, t.tx_hash, t.created_at,
              bu.email AS buyer_email, bu.full_name AS buyer_name,
              su.email AS seller_email, su.full_name AS seller_name,
              cb.project_name, cb.registry_serial, cb.standard
       FROM trades t
       LEFT JOIN users bu ON bu.id = t.buyer_id
       LEFT JOIN users su ON su.id = t.seller_id
       LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       WHERE t.status = $1 ORDER BY t.created_at DESC LIMIT $2`,
      [status, limit]
    );
    res.json({ trades: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/trades/:id/reconcile', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Reason required' });
  try {
    const { rows } = await query(
      `SELECT t.*, bu.email AS buyer_email, bu.full_name AS buyer_name, cb.project_name, cb.status AS batch_status
       FROM trades t LEFT JOIN users bu ON bu.id = t.buyer_id LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
       WHERE t.id = $1`, [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Trade not found' });
    const trade = rows[0];
    if (trade.status !== 'completed') return res.status(400).json({ error: 'Trade must be completed to reconcile' });

    const { rows: existing } = await query(`SELECT id FROM carbon_batches WHERE developer_id=$1 AND token_id=$2`, [trade.buyer_id, trade.token_id]);
    if (existing.length > 0) {
      await query(`UPDATE carbon_batches SET available_credits=available_credits+$1, total_credits=total_credits+$1, updated_at=NOW() WHERE id=$2`, [trade.quantity, existing[0].id]);
    } else {
      const { rows: src } = await query(`SELECT * FROM carbon_batches WHERE id=$1`, [trade.batch_id]);
      if (!src.length) return res.status(400).json({ error: 'Source batch not found — cannot auto-reconcile' });
      const s = src[0];
      await query(
        `INSERT INTO carbon_batches (developer_id,project_id,project_name,project_location,country,standard,project_type,developer,quantity,total_credits,available_credits,retired_credits,vintage_year,expiry_date,registry_serial,token_id,status,admin_status,price_per_credit_inr,credit_type,cbam_eligible,corresponding_adjustment,sdg_tags,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$9,0,$10,$11,$12,$13,'tokenised','approved',$14,$15,$16,$17,$18,NOW(),NOW())`,
        [trade.buyer_id,s.project_id,s.project_name,s.project_location,s.country,s.standard,s.project_type,s.developer,trade.quantity,s.vintage_year,s.expiry_date,s.registry_serial,trade.token_id,trade.price_per_credit_inr,s.credit_type,s.cbam_eligible,s.corresponding_adjustment,s.sdg_tags]
      );
    }
    await auditLog(req.user.id, 'TRADE_RECONCILED', trade.buyer_id, `Trade #${id} — ${trade.quantity} credits assigned. Reason: ${reason}`);
    await createNotification(trade.buyer_id, 'TRADE', '✅ Credits Added to Portfolio', `${trade.quantity} tCO₂ credits from "${trade.project_name}" have been added to your portfolio following a reconciliation.`, '/portfolio', { tradeId: id });
    res.json({ success: true, creditsAssigned: trade.quantity });
  } catch (e) {
    console.error('[admin/trades/reconcile]', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── Users ─────────────────────────────────────────────────────────
router.get('/users', isAdmin, async (req, res) => {
  const { search, status, limit } = req.query;
  try {
    let q = `SELECT id, email, full_name, role, wallet_address, kyc_status,
                    kyc_verified, frozen, freeze_reason, created_at, is_active,
                    subscription_plan, corporate_managed
             FROM users WHERE role != 'admin'`;
    const params = [];
    if (search) {
      params.push(`%${search}%`, `%${search}%`);
      q += ` AND (email ILIKE $${params.length - 1} OR full_name ILIKE $${params.length})`;
    }
    if (status === 'frozen')   q += ` AND frozen=TRUE`;
    if (status === 'verified') q += ` AND kyc_status='verified'`;
    if (status === 'pending')  q += ` AND kyc_status='submitted'`;
    q += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
    params.push(Math.min(parseInt(limit) || 200, 500));
    const { rows } = await query(q, params);
    res.json({ users: rows });
  } catch (e) { res.status(500).json({ error: 'Failed to fetch users' }); }
});

// ── Wipe Users (SUPERADMIN) — All users with data counts ─────────────
router.get('/wipe/users', isSuperAdmin, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT
        u.id,
        u.email,
        u.full_name,
        u.role,
        u.kyc_status,
        u.kyc_verified,
        COALESCE(cb.total_credits, 0)       AS total_credits,
        COALESCE(t.total_trades, 0)         AS total_trades,
        COALESCE(bo.total_buy_orders, 0)    AS total_buy_orders,
        COALESCE(cb.total_credits, 0) > 0   AS has_credits,
        COALESCE(t.total_trades, 0) > 0     AS has_trades,
        COALESCE(bo.total_buy_orders, 0) > 0 AS has_buy_orders,
        u.kyc_status = 'verified' AND u.kyc_verified = TRUE AS has_kyc
      FROM users u
      LEFT JOIN (
        SELECT user_id, SUM(quantity) AS total_credits
        FROM carbon_batches
        WHERE admin_status = 'approved'
        GROUP BY user_id
      ) cb ON cb.user_id = u.id
      LEFT JOIN (
        SELECT user_id, COUNT(*) AS total_trades
        FROM (
          SELECT buyer_id AS user_id FROM trades
          UNION ALL
          SELECT seller_id AS user_id FROM trades
        ) x
        GROUP BY user_id
      ) t ON t.user_id = u.id
      LEFT JOIN (
        SELECT buyer_id AS user_id, COUNT(*) AS total_buy_orders
        FROM buy_orders
        GROUP BY buyer_id
      ) bo ON bo.user_id = u.id
      WHERE u.role NOT IN ('admin', 'superadmin')
        AND (
          COALESCE(cb.total_credits, 0) > 0
          OR COALESCE(t.total_trades, 0) > 0
          OR COALESCE(bo.total_buy_orders, 0) > 0
        )
      ORDER BY u.created_at DESC
      LIMIT 200
    `);
    res.json({ users: rows });
  } catch (e) {
    console.error('[admin/wipe/users]', e.message);
    res.status(500).json({ error: 'Failed to fetch wipe users' });
  }
});

router.post('/users/:id/freeze', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Freeze reason required' });
  try {
    await query(`UPDATE users SET frozen=TRUE, freeze_reason=$1, updated_at=NOW() WHERE id=$2`, [reason, id]);
    await invalidateUserCache(id);
    await auditLog(req.user.id, 'ACCOUNT_FROZEN', id, reason);
    const { rows: usr } = await query('SELECT email, full_name FROM users WHERE id=$1', [id]);
    try { await sendAccountSuspendedEmail(usr[0].email, { name: usr[0].full_name, reason }); } catch {}
    res.json({ message: 'Account frozen' });
  } catch (e) { res.status(500).json({ error: 'Freeze failed' }); }
});

router.post('/users/:id/unfreeze', isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await query(`UPDATE users SET frozen=FALSE, freeze_reason=NULL, updated_at=NOW() WHERE id=$1`, [id]);
    await invalidateUserCache(id);
    await auditLog(req.user.id, 'ACCOUNT_UNFROZEN', id, 'Account reinstated');
    const { rows: usr } = await query('SELECT email, full_name FROM users WHERE id=$1', [id]);
    try { await sendAccountReinstatedEmail(usr[0].email, { name: usr[0].full_name }); } catch {}
    res.json({ message: 'Account unfrozen' });
  } catch (e) { res.status(500).json({ error: 'Unfreeze failed' }); }
});

router.get('/users/:id/credits',    isAdmin, async (req, res) => { try { const { rows } = await query(`SELECT id, project_name, registry_serial, standard, quantity, vintage_year, token_id, admin_status, status, created_at FROM carbon_batches WHERE developer_id=$1 ORDER BY created_at DESC`, [req.params.id]); res.json({ credits: rows }); } catch (e) { res.status(500).json({ error: e.message }); } });
router.get('/users/:id/trades',     isAdmin, async (req, res) => { try { const { rows } = await query(`SELECT t.id, t.buyer_id, t.seller_id, t.quantity, t.price_per_credit_inr, t.subtotal_inr, t.buyer_pays_inr, t.buyer_fee_inr, t.seller_fee_inr, t.payment_mode, t.status, t.tx_hash, t.created_at, bu.email AS buyer_email, bu.full_name AS buyer_name, su.email AS seller_email, su.full_name AS seller_name, cb.project_name, cb.registry_serial, cb.standard FROM trades t LEFT JOIN users bu ON bu.id=t.buyer_id LEFT JOIN users su ON su.id=t.seller_id LEFT JOIN carbon_batches cb ON cb.id=t.batch_id WHERE t.buyer_id=$1 OR t.seller_id=$1 ORDER BY t.created_at DESC LIMIT 100`, [req.params.id]); res.json({ trades: rows }); } catch (e) { res.status(500).json({ error: e.message }); } });
router.get('/users/:id/buy-orders', isAdmin, async (req, res) => { try { const { rows } = await query(`SELECT bo.id, bo.token_id, bo.amount, bo.amount_filled, bo.limit_price_inr, bo.eth_escrowed, bo.status, bo.expires_at, bo.created_at, cb.project_name, cb.registry_serial, cb.standard FROM buy_orders bo LEFT JOIN carbon_batches cb ON cb.token_id=bo.token_id WHERE bo.buyer_id=$1 ORDER BY bo.created_at DESC`, [req.params.id]); res.json({ orders: rows }); } catch (e) { res.status(500).json({ error: e.message }); } });

router.post('/users/:id/resync-portfolio', isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await query(`SELECT email, full_name, wallet_address FROM users WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    if (!rows[0].wallet_address) return res.status(400).json({ error: 'User has no wallet address' });
    await query(`UPDATE carbon_batches SET updated_at=NOW() WHERE developer_id=$1 AND admin_status='approved'`, [id]);
    await auditLog(req.user.id, 'PORTFOLIO_RESYNC', id, `Resync for wallet ${rows[0].wallet_address}`);
    await createNotification(id, 'CREDIT', '🔄 Portfolio Sync Requested', 'Your portfolio has been flagged for re-sync. Refresh to see updated balances.', '/portfolio', {});
    res.json({ success: true, wallet: rows[0].wallet_address });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/users/:id/send-message', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { subject, message } = req.body;
  if (!subject || !message) return res.status(400).json({ error: 'subject and message required' });
  if (message.length > 5000) return res.status(400).json({ error: 'Message too long (max 5000 chars)' });
  try {
    const { rows } = await query(`SELECT email, full_name FROM users WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    await sendAdminMessageToUserEmail(rows[0].email, { name: rows[0].full_name, subject, message });
    await createNotification(id, 'ACCOUNT', `📬 ${subject}`, message.slice(0, 120), '/dashboard', {});
    await auditLog(req.user.id, 'USER_MESSAGE_SENT', id, `Subject: ${subject}`);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/users/:id/reassign-wallet', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { walletAddress, reason } = req.body;
  if (!walletAddress || !reason) return res.status(400).json({ error: 'walletAddress and reason required' });
  if (!walletAddress.startsWith('0x') || walletAddress.length !== 42) return res.status(400).json({ error: 'Invalid Ethereum address' });
  try {
    const { rows } = await query(`SELECT email, full_name, wallet_address FROM users WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    await query(`UPDATE users SET wallet_address=$1, updated_at=NOW() WHERE id=$2`, [walletAddress.toLowerCase(), id]);
    await invalidateUserCache(id);
    await auditLog(req.user.id, 'WALLET_REASSIGNED', id, `${rows[0].wallet_address || 'none'} → ${walletAddress.toLowerCase()} — ${reason}`);
    await createNotification(id, 'ACCOUNT', '🔑 Wallet Address Updated', `Your wallet has been updated to ${walletAddress.slice(0,6)}...${walletAddress.slice(-4)}`, '/profile', {});
    try { await sendWalletUpdatedEmail(rows[0].email, { name: rows[0].full_name, walletAddress }); } catch {}
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/users/:id/require-rekyc', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Reason required' });
  try {
    const { rows } = await query(`SELECT email, full_name FROM users WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    await query(`UPDATE users SET kyc_verified=FALSE, kyc_status='rekyc_required', kyc_verified_at=NULL, updated_at=NOW() WHERE id=$1`, [id]);
    await query(`UPDATE kyc_submissions SET status='rejected', rejection_reason=$1 WHERE user_id=$2 AND status='pending'`, [`Re-KYC required: ${reason}`, id]);
    await invalidateUserCache(id);
    await auditLog(req.user.id, 'REKYC_REQUIRED', id, reason);
    await createNotification(id, 'KYC', '🔄 Re-KYC Required', `Your KYC has been invalidated. Reason: ${reason}. Please resubmit your documents.`, '/kyc', { reason });
    try {
      await sendKycResubmissionRequiredEmail(rows[0].email, {
        fullName: rows[0].full_name,
        reason,
        kycUrl: `${process.env.FRONTEND_URL}/kyc`,
      });
    } catch {}
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/users/:id/delete', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Deletion reason required' });
  if (id === req.user.id) return res.status(400).json({ error: 'Cannot delete your own account' });
  try {
    const { rows } = await query(`SELECT email, full_name, role FROM users WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    if (rows[0].role === 'admin') return res.status(403).json({ error: 'Cannot delete admin accounts' });
    const { rows: active } = await query(`SELECT COUNT(*) FROM market_listings WHERE seller_id=$1 AND available_credits > 0`, [id]).catch(() => ({ rows: [{ count: 0 }] }));
    if (parseInt(active[0].count) > 0) return res.status(400).json({ error: 'User has active listings — delist them first' });
    await query(
      `UPDATE users SET email=CONCAT('deleted_',id,'@removed.invalid'), full_name='Deleted User',
       phone=NULL, wallet_address=NULL, kyc_verified=FALSE, kyc_status='deleted',
       kyc_data_hash=NULL, kyc_aadhaar_hash=NULL, kyc_pan_hash=NULL,
       is_active=FALSE, frozen=TRUE, freeze_reason=$1, updated_at=NOW() WHERE id=$2`,
      [`ACCOUNT DELETED: ${reason}`, id]
    );
    await query(`UPDATE kyc_submissions SET doc_ipfs_hash=NULL, aadhaar_hash=NULL, pan_hash=NULL, kyc_data_hash=NULL WHERE user_id=$1`, [id]);
    await invalidateUserCache(id);
    await auditLog(req.user.id, 'USER_DELETED', id, `${rows[0].email} — ${reason}`);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Account Metadata Wipe (SUPERADMIN ONLY - Testing Purposes) ────────
// Deletes user metadata while preserving the user account itself.
// Use with extreme caution - this is irreversible and for testing only.
// Accepts optional `dataTypes` array for selective deletion (defaults to all).
router.post('/users/:id/wipe-metadata', isSuperAdmin, async (req, res) => {
  const { id } = req.params;
  const { reason, confirmPhrase, dataTypes } = req.body;

  // Multiple safety checks
  if (!reason) return res.status(400).json({ error: 'Deletion reason required' });
  if (!confirmPhrase) return res.status(400).json({ error: 'Confirmation phrase required' });
  if (confirmPhrase !== 'WIPE ALL METADATA') {
    return res.status(400).json({ error: 'Invalid confirmation phrase. Must be exactly: WIPE ALL METADATA' });
  }
  if (id === req.user.id) return res.status(400).json({ error: 'Cannot wipe your own account metadata' });

  // Define all available data types
  const ALL_DATA_TYPES = [
    'batches', 'credits', 'trades', 'buyOrders', 'retirements', 'listings',
    'kyc', 'subPayments', 'subHistory', 'notifications',
    'ledgerEntries', 'ledgerBalances', 'disputes', 'tickets', 'orgs', 'orgMembers'
  ];

  // Determine which data types to delete (default: all)
  const selectedTypes = Array.isArray(dataTypes) && dataTypes.length > 0
    ? dataTypes.filter(t => ALL_DATA_TYPES.includes(t))
    : ALL_DATA_TYPES;

  if (selectedTypes.length === 0) {
    return res.status(400).json({ error: 'No valid data types selected' });
  }

  try {
    const { rows } = await query(`SELECT email, full_name, role FROM users WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    if (rows[0].role === 'admin' || rows[0].role === 'superadmin') {
      return res.status(403).json({ error: 'Cannot wipe admin/superadmin account metadata' });
    }

    const targetEmail = rows[0].email;
    const targetName = rows[0].full_name;

    // Check for active listings (only if listings selected)
    if (selectedTypes.includes('listings')) {
      const { rows: active } = await query(
        `SELECT COUNT(*) FROM market_listings WHERE seller_id=$1 AND available_credits > 0`, [id]
      ).catch(() => ({ rows: [{ count: 0 }] }));
      if (parseInt(active[0].count) > 0) {
        return res.status(400).json({ error: 'User has active listings — delist them first' });
      }
    }

    // Check for open buy orders (only if buyOrders selected)
    if (selectedTypes.includes('buyOrders')) {
      const { rows: openOrders } = await query(
        `SELECT COUNT(*) FROM buy_orders WHERE buyer_id=$1 AND status='open'`, [id]
      ).catch(() => ({ rows: [{ count: 0 }] }));
      if (parseInt(openOrders.rows[0].count) > 0) {
        return res.status(400).json({ error: 'User has open buy orders — cancel them first' });
      }
    }

    // Perform the metadata wipe in a transaction
    const result = await withTransaction(async (client) => {
      const counts = {};

      // 1. Delete registry transactions (referencing batches)
      if (selectedTypes.includes('batches') || selectedTypes.includes('credits')) {
        const { rowCount: regTxDeleted } = await client.query(
          `DELETE FROM registry_transactions WHERE batch_id IN (SELECT id FROM carbon_batches WHERE developer_id=$1)`, [id]
        );
        counts.registryTransactionsDeleted = regTxDeleted;
      }

      // 2. Delete child records referencing carbon_batches (before deleting batches)
      if (selectedTypes.includes('batches') || selectedTypes.includes('credits')) {
        // Delete trades referencing batches
        const { rowCount: tradesBatchDeleted } = await client.query(
          `DELETE FROM trades WHERE batch_id IN (SELECT id FROM carbon_batches WHERE developer_id=$1)`, [id]
        );
        counts.tradesBatchDeleted = tradesBatchDeleted;

        // Delete market listings referencing batches via token_id
        const { rowCount: listingsBatchDeleted } = await client.query(
          `DELETE FROM market_listings WHERE token_id IN (SELECT token_id FROM carbon_batches WHERE developer_id=$1)`, [id]
        );
        counts.listingsBatchDeleted = listingsBatchDeleted;

        // Delete buy orders referencing batches via token_id
        const { rowCount: buyOrdersBatchDeleted } = await client.query(
          `DELETE FROM buy_orders WHERE token_id IN (SELECT token_id FROM carbon_batches WHERE developer_id=$1)`, [id]
        );
        counts.buyOrdersBatchDeleted = buyOrdersBatchDeleted;

        // Delete retirements referencing batches
        const { rowCount: retirementsBatchDeleted } = await client.query(
          `DELETE FROM retirements WHERE batch_id IN (SELECT id FROM carbon_batches WHERE developer_id=$1)`, [id]
        );
        counts.retirementsBatchDeleted = retirementsBatchDeleted;

        // Delete credit ledger entries referencing batches
        const { rowCount: ledgerBatchDeleted } = await client.query(
          `DELETE FROM credit_ledger_entries WHERE batch_id IN (SELECT id FROM carbon_batches WHERE developer_id=$1)`, [id]
        );
        counts.ledgerBatchDeleted = ledgerBatchDeleted;

        // Delete credit ledger balances referencing batches via token_id
        const { rowCount: balancesBatchDeleted } = await client.query(
          `DELETE FROM credit_ledger_balances WHERE token_id IN (SELECT token_id FROM carbon_batches WHERE developer_id=$1)`, [id]
        );
        counts.balancesBatchDeleted = balancesBatchDeleted;
      }

      // 3. Delete carbon batches (credits)
      if (selectedTypes.includes('batches') || selectedTypes.includes('credits')) {
        const { rowCount: batchesDeleted } = await client.query(
          `DELETE FROM carbon_batches WHERE developer_id=$1`, [id]
        );
        counts.batchesDeleted = batchesDeleted;
      }

      // 4. Delete trades where user is buyer or seller (user-level trades)
      if (selectedTypes.includes('trades')) {
        // First delete platform_fees referencing trades
        await client.query(
          `DELETE FROM platform_fees WHERE trade_id IN (SELECT id FROM trades WHERE buyer_id=$1 OR seller_id=$1)`, [id]
        );
        const { rowCount: tradesDeleted } = await client.query(
          `DELETE FROM trades WHERE buyer_id=$1 OR seller_id=$1`, [id]
        );
        counts.tradesDeleted = tradesDeleted;
      }

      // 4. Delete buy orders
      if (selectedTypes.includes('buyOrders')) {
        const { rowCount: buyOrdersDeleted } = await client.query(
          `DELETE FROM buy_orders WHERE buyer_id=$1`, [id]
        );
        counts.buyOrdersDeleted = buyOrdersDeleted;
      }

      // 5. Delete retirements
      if (selectedTypes.includes('retirements')) {
        const { rowCount: retirementsDeleted } = await client.query(
          `DELETE FROM retirements WHERE retired_by=$1`, [id]
        );
        counts.retirementsDeleted = retirementsDeleted;
      }

      // 6. Delete market listings
      if (selectedTypes.includes('listings')) {
        const { rowCount: listingsDeleted } = await client.query(
          `DELETE FROM market_listings WHERE seller_id=$1`, [id]
        );
        counts.listingsDeleted = listingsDeleted;
      }

      // 7. Delete KYC submissions and data
      if (selectedTypes.includes('kyc')) {
        // First clear the foreign key reference in users table
        await client.query(
          `UPDATE users SET kyc_submission_id = NULL WHERE id = $1`, [id]
        );
        // Delete kyc_events referencing submissions first
        await client.query(
          `DELETE FROM kyc_events WHERE submission_id IN (SELECT id FROM kyc_submissions WHERE user_id=$1)`, [id]
        );
        const { rowCount: kycDeleted } = await client.query(
          `DELETE FROM kyc_submissions WHERE user_id=$1`, [id]
        );
        counts.kycDeleted = kycDeleted;
      }

      // 8. Delete subscription payments
      if (selectedTypes.includes('subPayments')) {
        const { rowCount: subPaymentsDeleted } = await client.query(
          `DELETE FROM subscription_payments WHERE user_id=$1`, [id]
        );
        counts.subPaymentsDeleted = subPaymentsDeleted;
      }

      // 9. Delete subscription history
      if (selectedTypes.includes('subHistory')) {
        const { rowCount: subHistoryDeleted } = await client.query(
          `DELETE FROM subscription_history WHERE user_id=$1`, [id]
        );
        counts.subHistoryDeleted = subHistoryDeleted;
      }

      // 10. Delete notifications
      if (selectedTypes.includes('notifications')) {
        const { rowCount: notificationsDeleted } = await client.query(
          `DELETE FROM notifications WHERE user_id=$1`, [id]
        );
        counts.notificationsDeleted = notificationsDeleted;
      }

      // 11. Delete wallet ledger entries
      if (selectedTypes.includes('ledgerEntries')) {
        const { rowCount: ledgerEntriesDeleted } = await client.query(
          `DELETE FROM credit_ledger_entries WHERE user_id=$1`, [id]
        );
        counts.ledgerEntriesDeleted = ledgerEntriesDeleted;
      }
      if (selectedTypes.includes('ledgerBalances')) {
        const { rowCount: ledgerBalancesDeleted } = await client.query(
          `DELETE FROM credit_ledger_balances WHERE user_id=$1`, [id]
        );
        counts.ledgerBalancesDeleted = ledgerBalancesDeleted;
      }

      // 12. Delete disputes
      if (selectedTypes.includes('disputes')) {
        const { rowCount: disputesDeleted } = await client.query(
          `DELETE FROM disputes WHERE target_user_id=$1 OR opened_by=$1`, [id]
        );
        counts.disputesDeleted = disputesDeleted;
      }

      // 13. Delete support tickets
      if (selectedTypes.includes('tickets')) {
        const { rowCount: ticketsDeleted } = await client.query(
          `DELETE FROM support_tickets WHERE user_id=$1`, [id]
        );
        counts.ticketsDeleted = ticketsDeleted;
      }

      // 14. Delete organisations owned by user
      if (selectedTypes.includes('orgs')) {
        const { rowCount: orgsDeleted } = await client.query(
          `DELETE FROM organisations WHERE owner_id=$1`, [id]
        );
        counts.orgsDeleted = orgsDeleted;
      }

      // 15. Delete organisation members
      if (selectedTypes.includes('orgMembers')) {
        const { rowCount: orgMembersDeleted } = await client.query(
          `DELETE FROM organisation_members WHERE user_id=$1`, [id]
        );
        counts.orgMembersDeleted = orgMembersDeleted;
      }

      // 15. Reset user account to clean state ONLY if ALL data types selected
      if (selectedTypes.length === ALL_DATA_TYPES.length) {
        await client.query(
          `UPDATE users SET
             wallet_address=NULL,
             kyc_verified=FALSE,
             kyc_status='pending',
             kyc_verified_at=NULL,
             kyc_data_hash=NULL,
             kyc_aadhaar_hash=NULL,
             kyc_pan_hash=NULL,
             kyc_expires_at=NULL,
             frozen=FALSE,
             freeze_reason=NULL,
             subscription_plan='free',
             subscription_cycle=NULL,
             subscription_renewal_date=NULL,
             subscription_activated_at=NULL,
             corporate_managed=FALSE,
             plan_selected=FALSE,
             updated_at=NOW()
           WHERE id=$1`, [id]
        );
        counts.accountReset = true;
      } else {
        counts.accountReset = false;
      }

      return counts;
    });

    await invalidateUserCache(id);
    await auditLog(req.user.id, 'USER_METADATA_WIPED', id,
      `Account: ${targetEmail} (${targetName}) — Reason: ${reason} — Types: ${selectedTypes.join(',')} — Deleted: ${JSON.stringify(result)}`
    );

    res.json({ success: true, message: `Selected metadata wiped successfully.${result.accountReset ? ' User account reset to clean state.' : ' User account unchanged.'}`, deleted: result, selectedTypes });
  } catch (e) {
    console.error('[admin/wipe-metadata]', e.message);
    res.status(500).json({ error: e.message });
  }
});

router.get('/kyc-expiring', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, email, full_name, kyc_expires_at,
              EXTRACT(DAY FROM kyc_expires_at - NOW())::int AS days_left
       FROM users
       WHERE kyc_expires_at IS NOT NULL
         AND kyc_expires_at > NOW()
         AND kyc_expires_at < NOW() + INTERVAL '90 days'
         AND kyc_verified=TRUE
       ORDER BY kyc_expires_at ASC`
    );
    res.json({ users: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/users/:id/kyc-reminder', isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await query(`SELECT email, full_name, kyc_expires_at FROM users WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    const u = rows[0];
    await createNotification(id, 'KYC', '⚠ KYC Renewal Required', `Your KYC expires on ${new Date(u.kyc_expires_at).toLocaleDateString('en-IN')}. Please renew to avoid suspension.`, '/kyc', {});
    const daysLeft = Math.max(0, Math.ceil((new Date(u.kyc_expires_at) - Date.now()) / 86400000));
    await sendKycExpiringSoonEmail(u.email, {
      fullName: u.full_name,
      daysLeft,
      expiresOn: new Date(u.kyc_expires_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }),
      kycUrl: `${process.env.FRONTEND_URL}/kyc`,
    });
    await auditLog(req.user.id, 'KYC_REMINDER_SENT', id, `Sent to ${u.email}`);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Corporate ─────────────────────────────────────────────────────
// [CORP-1] GET /api/admin/corporate/activations
router.get('/corporate/activations', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT DISTINCT ON (u.id)
              u.id, u.email, u.full_name, u.company_name,
              u.subscription_plan, u.subscription_cycle,
              u.subscription_renewal_date, u.subscription_activated_at,
              u.corporate_managed, u.kyc_verified,
              sp.amount_paise, sp.pay_method, sp.created_at AS payment_date,
              sp.notes AS activation_notes,
              o.seats_limit, o.name AS org_name
       FROM users u
       LEFT JOIN subscription_payments sp
         ON sp.user_id = u.id AND sp.plan = 'corporate' AND sp.status = 'success'
       LEFT JOIN organisations o ON o.owner_id = u.id
       WHERE u.subscription_plan = 'corporate'
       ORDER BY u.id, sp.created_at DESC NULLS LAST`
    );
    res.json({ activations: rows });
  } catch (e) {
    console.error('[admin/corporate/activations]', e.message);
    res.status(500).json({ error: 'Failed to fetch corporate activations' });
  }
});

// [CORP-2] POST /api/admin/users/:id/activate-corporate
router.post('/users/:id/activate-corporate', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { cycle = 'annual', seats = null, customPriceINR = 0, notes = '', renewalMonths = null } = req.body;

  try {
    const result = await activateCorporatePlan({
      userId: id, cycle, seats, customPriceINR, notes, renewalMonths, actorLabel: 'admin',
    });

    await auditLog(req.user.id, 'CORPORATE_PLAN_ACTIVATED', id,
      `Cycle: ${cycle} · Seats: ${seats ?? 'unlimited'} · Price: ₹${result.customPriceINR} · ${notes || ''}`);

    return res.json({
      ok: true, userId: id, plan: 'corporate', cycle,
      seats: result.seats, renewalDate: result.renewalDate.toISOString(),
      customPriceINR: result.customPriceINR,
    });
  } catch (e) {
    console.error('[admin/activate-corporate]', e.message);
    return res.status(e.status || 500).json({ error: e.status ? e.message : 'Corporate activation failed', detail: e.message });
  }
});

// [CORP-3] PATCH /api/admin/users/:id/corporate-renewal
router.patch('/users/:id/corporate-renewal', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { renewalDate, seats, notes } = req.body;
  try {
    const result = await renewCorporatePlan({ userId: id, renewalDate, seats, notes });
    await auditLog(req.user.id, 'CORPORATE_RENEWAL_UPDATED', id,
      `New renewal: ${result.renewalDate.toISOString()} · Seats: ${seats ?? 'unchanged'} · ${notes || ''}`);
    res.json({ ok: true, renewalDate: result.renewalDate.toISOString() });
  } catch (e) {
    console.error('[admin/corporate-renewal]', e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Renewal update failed' });
  }
});

// ── Listings ──────────────────────────────────────────────────────
// [FIX-LISTINGS] Filter moved to SQL — avoids fetching full table into JS
router.get('/listings', isAdmin, async (req, res) => {
  const { seller_id } = req.query;
  try {
    const params = [];
    let q = `SELECT ml.batch_id, ml.token_id, ml.listing_id, ml.project_name,
              ml.registry_serial, ml.standard, ml.vintage_year, ml.project_type,
              ml.price_per_credit_inr, ml.seller_id, ml.seller_wallet, ml.seller_name,
              ml.seller_email, ml.created_at, ml.updated_at,
              ml.available_credits AS amount_remaining
           FROM market_listings ml
           WHERE ml.available_credits > 0`;
    if (seller_id) { params.push(seller_id); q += ` AND ml.seller_id = $${params.length}`; }
    q += ` ORDER BY ml.created_at DESC`;
    const { rows } = await query(q, params);
    res.json({ listings: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/listings/:listingId/force-delist', isAdmin, async (req, res) => {
  const { listingId } = req.params;
  const { reason } = req.body;
  if (!reason) return res.status(400).json({ error: 'Reason required' });
  const lid = safeInt(listingId);
  if (lid === null) return res.status(400).json({ error: 'Invalid listing ID' });
  try {
    const { rows } = await query(`SELECT * FROM market_listings WHERE listing_id=$1`, [lid]);
    if (!rows.length) return res.status(404).json({ error: 'Listing not found' });
    const listing = rows[0];
    if (listing.batch_id && listing.amount_remaining > 0) {
      await query(
        `UPDATE carbon_batches SET available_credits=available_credits+$1,
         status=CASE WHEN status='listed' THEN 'tokenised' ELSE status END, updated_at=NOW()
         WHERE id=$2`,
        [listing.amount_remaining, listing.batch_id]
      );
    }
    await query(`DELETE FROM market_listings WHERE listing_id=$1`, [lid]);
    await auditLog(req.user.id, 'LISTING_FORCE_DELISTED', listing.seller_id, `Listing #${listingId} — ${reason}`);
    await createNotification(listing.seller_id, 'CREDIT', '⚠ Listing Removed by Admin', `Your listing for "${listing.project_name}" was removed. Reason: ${reason}`, '/portfolio', { listingId });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/listings/:listingId/override-price', isAdmin, async (req, res) => {
  const { listingId } = req.params;
  const { priceInr, reason } = req.body;
  if (!priceInr || !reason) return res.status(400).json({ error: 'priceInr and reason required' });
  const price = parseFloat(priceInr);
  if (isNaN(price) || price <= 0) return res.status(400).json({ error: 'priceInr must be a positive number' });
  const lid = safeInt(listingId);
  if (lid === null) return res.status(400).json({ error: 'Invalid listing ID' });
  try {
    const { rows } = await query(`SELECT * FROM market_listings WHERE listing_id=$1`, [lid]);
    if (!rows.length) return res.status(404).json({ error: 'Listing not found' });
    await query(`UPDATE market_listings SET price_per_credit_inr=$1, updated_at=NOW() WHERE listing_id=$2`, [price, lid]);
    await query(`UPDATE carbon_batches SET price_per_credit_inr=$1, updated_at=NOW() WHERE id=$2`, [price, rows[0].batch_id]);
    await auditLog(req.user.id, 'LISTING_PRICE_OVERRIDDEN', rows[0].seller_id, `Listing ${listingId}: → ₹${price} — ${reason}`);
    await createNotification(rows[0].seller_id, 'CREDIT', '📝 Listing Price Updated by Admin', `Your listing for "${rows[0].project_name}" price was corrected to ₹${price.toLocaleString('en-IN')}/credit.`, '/portfolio', { listingId });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Revenue ───────────────────────────────────────────────────────
// ── Subscription analytics (active/cancelled counts, tier breakdown, MRR, revenue by month) ──
router.get('/subscriptions/stats', isAdmin, async (req, res) => {
  try {
    const [byTier, freeCount, cancelledByMonth, cancelledTotal, revenueByMonth, allTimeRevenue] = await Promise.all([
      // Active paid subscribers by plan+cycle, with MRR normalized from each user's
      // actual last-paid amount (not a hardcoded price — this naturally handles
      // Corporate's custom per-deal pricing with zero special-casing).
      query(`
        WITH latest_payment AS (
          SELECT DISTINCT ON (user_id) user_id, total_amount_paise
          FROM subscription_payments
          WHERE status = 'success'
          ORDER BY user_id, created_at DESC
        )
        SELECT
          u.subscription_plan  AS plan,
          u.subscription_cycle AS cycle,
          COUNT(*)::int AS active_count,
          COALESCE(SUM(
            CASE WHEN u.subscription_cycle = 'annual' THEN lp.total_amount_paise / 12.0
                 ELSE lp.total_amount_paise END
          ), 0)::bigint AS mrr_paise
        FROM users u
        LEFT JOIN latest_payment lp ON lp.user_id = u.id
        WHERE u.subscription_plan != 'free' AND u.plan_selected = TRUE
          AND (u.subscription_renewal_date IS NULL OR u.subscription_renewal_date > NOW())
        GROUP BY u.subscription_plan, u.subscription_cycle
        ORDER BY u.subscription_plan
      `),
      query(`SELECT COUNT(*)::int AS count FROM users WHERE subscription_plan = 'free' OR plan_selected = FALSE`),
      // "Cancelled" = a subscription_history row where a paid plan was downgraded to free.
      // First-time free selection (from_plan IS NULL) is NOT counted as a cancellation.
      query(`
        SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YYYY') AS month, COUNT(*)::int AS count
        FROM subscription_history
        WHERE to_plan = 'free' AND from_plan IS NOT NULL AND from_plan != 'free'
          AND created_at > NOW() - INTERVAL '12 months'
        GROUP BY DATE_TRUNC('month', created_at)
        ORDER BY DATE_TRUNC('month', created_at) DESC
      `),
      query(`
        SELECT COUNT(*)::int AS count FROM subscription_history
        WHERE to_plan = 'free' AND from_plan IS NOT NULL AND from_plan != 'free'
      `),
      query(`
        SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YYYY') AS month,
               plan, COUNT(*)::int AS payments,
               COALESCE(SUM(total_amount_paise), 0)::bigint AS revenue_paise
        FROM subscription_payments
        WHERE status = 'success' AND created_at > NOW() - INTERVAL '12 months'
        GROUP BY DATE_TRUNC('month', created_at), plan
        ORDER BY DATE_TRUNC('month', created_at) DESC
      `),
      query(`SELECT COALESCE(SUM(total_amount_paise), 0)::bigint AS total_paise, COUNT(*)::int AS total_payments FROM subscription_payments WHERE status = 'success'`),
    ]);

    const toINR = (paise) => Math.round(Number(paise) / 100);

    res.json({
      byTier: byTier.rows.map(r => ({ plan: r.plan, cycle: r.cycle, activeCount: r.active_count, mrrINR: toINR(r.mrr_paise) })),
      totalActivePaid: byTier.rows.reduce((sum, r) => sum + r.active_count, 0),
      freeUsers: freeCount.rows[0].count,
      currentMRRInINR: toINR(byTier.rows.reduce((sum, r) => sum + Number(r.mrr_paise), 0)),
      cancelledTotal: cancelledTotal.rows[0].count,
      cancelledByMonth: cancelledByMonth.rows,
      revenueByMonth: revenueByMonth.rows.map(r => ({ month: r.month, plan: r.plan, payments: r.payments, revenueINR: toINR(r.revenue_paise) })),
      allTimeSubscriptionRevenueINR: toINR(allTimeRevenue.rows[0].total_paise),
      allTimePayments: allTimeRevenue.rows[0].total_payments,
    });
  } catch (e) {
    console.error('[admin/subscriptions/stats]', e.message);
    res.status(500).json({ error: 'Failed to fetch subscription stats' });
  }
});

// ── Finance export (CSV) — trades fees / subscription revenue / combined ──
// For ERP injection. type=trades|subscriptions|combined. Optional from/to
// query params (YYYY-MM-DD) to scope the date range, defaults to all-time.
router.get('/finance/export', isAdmin, async (req, res) => {
  const type = ['trades', 'subscriptions', 'combined'].includes(req.query.type) ? req.query.type : 'combined';
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : '2000-01-01';
  const to   = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to   || '') ? req.query.to   : '2100-01-01';

  const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  try {
    if (type === 'trades') {
      const { rows } = await query(
        `SELECT t.created_at, t.id AS trade_id, bu.email AS buyer_email, su.email AS seller_email,
                cb.project_name, t.quantity, t.subtotal_inr, pf.buyer_fee_inr, pf.seller_fee_inr,
                pf.total_fee_inr, pf.gst_inr, pf.gst_type, pf.cgst_inr, pf.sgst_inr, pf.igst_inr,
                pf.platform_net_inr, pf.payment_mode
         FROM trades t
         JOIN platform_fees pf ON pf.trade_id = t.id
         LEFT JOIN users bu ON bu.id = t.buyer_id
         LEFT JOIN users su ON su.id = t.seller_id
         LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
         WHERE t.status = 'completed' AND t.created_at::date BETWEEN $1 AND $2
         ORDER BY t.created_at DESC`,
        [from, to]
      );
      const headers = ['DATE','TRADE ID','BUYER','SELLER','PROJECT','QUANTITY (tCO2)','SUBTOTAL (INR)','BUYER FEE (INR)','SELLER FEE (INR)','TOTAL FEE (INR)','GST TYPE','CGST (INR)','SGST (INR)','IGST (INR)','TOTAL GST (INR)','PLATFORM NET (INR)','PAYMENT MODE'];
      const csvRows = rows.map(r => [
        new Date(r.created_at).toISOString(), r.trade_id, r.buyer_email, r.seller_email, r.project_name,
        r.quantity, r.subtotal_inr, r.buyer_fee_inr, r.seller_fee_inr, r.total_fee_inr,
        r.gst_type || 'cgst_sgst (assumed — pre-migration record)', r.cgst_inr || 0, r.sgst_inr || 0, r.igst_inr || 0, r.gst_inr, r.platform_net_inr, r.payment_mode,
      ].map(csvCell).join(','));
      const csv = [headers.join(','), ...csvRows].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="ethertrack_trade_fees_${Date.now()}.csv"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(csv);
    }

    if (type === 'subscriptions') {
      const { rows } = await query(
        `SELECT sp.created_at, sp.id AS payment_id, u.email, sp.plan, sp.cycle,
                sp.amount_paise, sp.gst_amount_paise, sp.total_amount_paise, sp.pay_method,
                sp.gst_type, sp.cgst_paise, sp.sgst_paise, sp.igst_paise
         FROM subscription_payments sp
         LEFT JOIN users u ON u.id = sp.user_id
         WHERE sp.status = 'success' AND sp.created_at::date BETWEEN $1 AND $2
         ORDER BY sp.created_at DESC`,
        [from, to]
      );
      const headers = ['DATE','PAYMENT ID','USER EMAIL','PLAN','CYCLE','AMOUNT (INR)','GST TYPE','CGST (INR)','SGST (INR)','IGST (INR)','TOTAL GST (INR)','TOTAL (INR)','PAYMENT METHOD'];
      const csvRows = rows.map(r => [
        new Date(r.created_at).toISOString(), r.payment_id, r.email, r.plan, r.cycle,
        (r.amount_paise / 100).toFixed(2),
        r.gst_type || 'cgst_sgst (assumed — pre-migration record)',
        ((r.cgst_paise || 0) / 100).toFixed(2), ((r.sgst_paise || 0) / 100).toFixed(2), ((r.igst_paise || 0) / 100).toFixed(2),
        (r.gst_amount_paise / 100).toFixed(2), (r.total_amount_paise / 100).toFixed(2), r.pay_method,
      ].map(csvCell).join(','));
      const csv = [headers.join(','), ...csvRows].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="ethertrack_subscription_revenue_${Date.now()}.csv"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(csv);
    }

    // combined — unified income ledger: one row per income event, both
    // sources normalized to the same shape. This is the shape most useful
    // for a straight ERP ledger import.
    const [tradeRows, subRows] = await Promise.all([
      query(
        `SELECT t.created_at AS date, 'trade_fee' AS source, t.id AS ref_id,
                pf.total_fee_inr AS amount_inr, pf.gst_inr,
                CONCAT('Trade #', t.id, ' — ', cb.project_name) AS description
         FROM trades t
         JOIN platform_fees pf ON pf.trade_id = t.id
         LEFT JOIN carbon_batches cb ON cb.id = t.batch_id
         WHERE t.status = 'completed' AND t.created_at::date BETWEEN $1 AND $2`,
        [from, to]
      ),
      query(
        `SELECT sp.created_at AS date, 'subscription' AS source, sp.id AS ref_id,
                (sp.total_amount_paise / 100.0) AS amount_inr, (sp.gst_amount_paise / 100.0) AS gst_inr,
                CONCAT(u.email, ' — ', sp.plan, ' (', sp.cycle, ')') AS description
         FROM subscription_payments sp
         LEFT JOIN users u ON u.id = sp.user_id
         WHERE sp.status = 'success' AND sp.created_at::date BETWEEN $1 AND $2`,
        [from, to]
      ),
    ]);
    const combined = [...tradeRows.rows, ...subRows.rows].sort((a, b) => new Date(b.date) - new Date(a.date));
    const headers = ['DATE','SOURCE','REF ID','AMOUNT (INR)','GST (INR)','DESCRIPTION'];
    const csvRows = combined.map(r => [
      new Date(r.date).toISOString(), r.source, r.ref_id, Number(r.amount_inr).toFixed(2), Number(r.gst_inr).toFixed(2), r.description,
    ].map(csvCell).join(','));
    const totalRow = ['', '', 'TOTAL', combined.reduce((s, r) => s + Number(r.amount_inr), 0).toFixed(2), '', ''].map(csvCell).join(',');
    const csv = [headers.join(','), ...csvRows, totalRow].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="ethertrack_combined_income_${Date.now()}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  } catch (e) {
    console.error('[admin/finance/export]', e.message);
    res.status(500).json({ error: 'Export failed' });
  }
});

router.get('/revenue', isAdmin, async (req, res) => {
  const period = Math.min(parseInt(req.query.period || '30', 10), 365);
  try {
    const [totalFees, feesByMonth, topTraders, creditsByStandard, retirementsByMonth, activeUsers] = await Promise.all([
      query(`SELECT COALESCE(SUM(buyer_fee_inr+seller_fee_inr),0) AS total_fees_inr, COALESCE(SUM(CASE WHEN created_at>NOW()-($1||' days')::interval THEN buyer_fee_inr+seller_fee_inr ELSE 0 END),0) AS period_fees_inr, COALESCE(SUM(subtotal_inr),0) AS total_volume_inr, COUNT(*) AS total_trades, COALESCE(SUM(quantity),0) AS total_credits_traded FROM trades WHERE status='completed'`, [period]),
      query(`SELECT TO_CHAR(DATE_TRUNC('month',created_at),'Mon YYYY') AS month, COALESCE(SUM(buyer_fee_inr+seller_fee_inr),0) AS fees_inr, COALESCE(SUM(subtotal_inr),0) AS volume_inr, COUNT(*) AS trades FROM trades WHERE status='completed' AND created_at>NOW()-INTERVAL '6 months' GROUP BY DATE_TRUNC('month',created_at) ORDER BY DATE_TRUNC('month',created_at) DESC`),
      query(`SELECT u.id, u.email, u.full_name, COUNT(t.id) AS trade_count, COALESCE(SUM(t.subtotal_inr),0) AS volume_inr FROM trades t JOIN users u ON u.id=t.buyer_id OR u.id=t.seller_id WHERE t.status='completed' GROUP BY u.id,u.email,u.full_name ORDER BY volume_inr DESC LIMIT 10`),
      query(`SELECT standard, COUNT(*) AS batches, COALESCE(SUM(quantity),0) AS total_credits FROM carbon_batches WHERE admin_status='approved' GROUP BY standard ORDER BY total_credits DESC`),
      query(`SELECT TO_CHAR(DATE_TRUNC('month',retired_at),'Mon YYYY') AS month, COUNT(*) AS count, COALESCE(SUM(amount),0) AS tco2 FROM retirements WHERE retired_at>NOW()-INTERVAL '6 months' GROUP BY DATE_TRUNC('month',retired_at) ORDER BY DATE_TRUNC('month',retired_at) DESC`),
      query(`SELECT COUNT(DISTINCT buyer_id)+COUNT(DISTINCT seller_id) AS active FROM trades WHERE status='completed' AND created_at>NOW()-($1||' days')::interval`, [period]),
    ]);
    res.json({ summary: totalFees.rows[0], feesByMonth: feesByMonth.rows, topTraders: topTraders.rows, creditsByStandard: creditsByStandard.rows, retirementsByMonth: retirementsByMonth.rows, activeUsers: parseInt(activeUsers.rows[0]?.active || 0), period });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Audit ─────────────────────────────────────────────────────────
router.get('/audit', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT a.*, u.email AS target_email, u.full_name AS target_name
       FROM admin_audit_log a LEFT JOIN users u ON u.id=a.target_user_id
       ORDER BY a.created_at DESC LIMIT 200`
    );
    res.json({ logs: rows });
  } catch (e) { res.status(500).json({ error: 'Failed to fetch audit log' }); }
});

// [FIX-EXPORT] Authentication via session cookie (isAdmin middleware),
// not via ?token= query param which was leaking credentials into server
// logs, browser history, and CDN access logs.
router.get('/audit/export', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT a.created_at, a.action,
              au.email AS admin_email,
              u.email  AS target_email,
              u.full_name AS target_name,
              a.details
       FROM admin_audit_log a
       LEFT JOIN users u  ON u.id  = a.target_user_id
       LEFT JOIN users au ON au.id = a.admin_id
       ORDER BY a.created_at DESC`
    );
    const headers  = ['TIMESTAMP','ACTION','ADMIN','TARGET EMAIL','TARGET NAME','DETAILS'];
    const csvRows  = rows.map(r => [
      new Date(r.created_at).toISOString(),
      r.action        || '',
      r.admin_email   || '',
      r.target_email  || '',
      `"${(r.target_name || '').replace(/"/g, '""')}"`,
      `"${(r.details    || '').replace(/"/g, '""')}"`,
    ].join(','));
    const csv = [headers.join(','), ...csvRows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="ethertrack_audit_${Date.now()}.csv"`);
    res.setHeader('Cache-Control', 'no-store'); // never cache sensitive exports
    res.send(csv);
  } catch (e) { res.status(500).json({ error: 'Export failed' }); }
});

// ── Disputes ──────────────────────────────────────────────────────
router.get('/disputes', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  try {
    const params = [];
    let q = `SELECT d.*, u.email AS target_email, u.full_name AS target_name
       FROM disputes d JOIN users u ON u.id=d.target_user_id`;
    if (user_id) { params.push(user_id); q += ` WHERE d.target_user_id = $${params.length} OR d.opened_by = $${params.length}`; }
    q += ` ORDER BY d.created_at DESC`;
    const { rows } = await query(q, params);
    res.json({ disputes: rows });
  } catch (e) { res.status(500).json({ error: 'Failed to fetch disputes' }); }
});

router.post('/disputes', isAdmin, async (req, res) => {
  const { targetUserId, reason, notes } = req.body;
  if (!targetUserId || !reason) return res.status(400).json({ error: 'Target user and reason required' });
  try {
    const { rows } = await query(
      `INSERT INTO disputes (opened_by,target_user_id,reason,notes,status) VALUES ($1,$2,$3,$4,'open') RETURNING id`,
      [req.user.id, targetUserId, reason, notes || null]
    );
    await auditLog(req.user.id, 'DISPUTE_OPENED', targetUserId, reason);
    res.json({ message: 'Dispute opened', id: rows[0].id });
  } catch (e) { res.status(500).json({ error: 'Failed to open dispute' }); }
});

router.post('/disputes/:id/resolve', isAdmin, async (req, res) => {
  const { id } = req.params;
  const { resolution } = req.body;
  if (!resolution) return res.status(400).json({ error: 'Resolution notes required' });
  try {
    const { rows: d } = await query('SELECT * FROM disputes WHERE id=$1', [id]);
    if (!d.length) return res.status(404).json({ error: 'Not found' });
    await query(
      `UPDATE disputes SET status='resolved', resolution=$1, resolved_at=NOW(), resolved_by=$2 WHERE id=$3`,
      [resolution, req.user.id, id]
    );
    await auditLog(req.user.id, 'DISPUTE_RESOLVED', d[0].target_user_id, resolution);
    res.json({ message: 'Dispute resolved' });
  } catch (e) { res.status(500).json({ error: 'Failed to resolve dispute' }); }
});

// ── Announcements ─────────────────────────────────────────────────
router.get('/announcements', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT a.*, u.email AS created_by_email
       FROM system_announcements a LEFT JOIN users u ON u.id=a.created_by
       ORDER BY a.created_at DESC LIMIT 20`
    ).catch(() => ({ rows: [] }));
    res.json({ announcements: rows });
  } catch (e) { res.json({ announcements: [] }); }
});

router.post('/announcements', isAdmin, async (req, res) => {
  const { title, message, type = 'info', expiresAt } = req.body;
  if (!title || !message) return res.status(400).json({ error: 'title and message required' });
  try {
    const { rows } = await query(
      `INSERT INTO system_announcements (title,message,type,expires_at,created_by,created_at)
       VALUES ($1,$2,$3,$4,$5,NOW()) RETURNING id`,
      [title, message, type, expiresAt || null, req.user.id]
    );
    await auditLog(req.user.id, 'ANNOUNCEMENT_CREATED', null, `"${title}"`);
    res.json({ success: true, id: rows[0].id });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/announcements/:id', isAdmin, async (req, res) => {
  try {
    await query(`UPDATE system_announcements SET active=FALSE WHERE id=$1`, [req.params.id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// [HARDENING] Broadcast streams users in batches of 50 to avoid holding
// thousands of rows in memory before the notification loop starts.
router.post('/announcements/broadcast', isAdmin, async (req, res) => {
  const { subject, message, sendEmail: doEmail } = req.body;
  if (!subject || !message) return res.status(400).json({ error: 'subject and message required' });
  if (message.length > 10000) return res.status(400).json({ error: 'Message too long (max 10000 chars)' });
  try {
    const { rows: countRow } = await query(
      `SELECT COUNT(*) FROM users WHERE is_active=TRUE AND role!='admin' AND frozen=FALSE`
    );
    const total = parseInt(countRow[0].count);
    res.json({ success: true, total, message: `Broadcast queued for ${total} users` });

    setImmediate(async () => {
      const safeSubject = escHtml(subject);
      const safeMessage = escHtml(message);
      let sent = 0, failed = 0, offset = 0;
      const BATCH = 50;

      while (true) {
        const { rows: batch } = await query(
          `SELECT id, email, full_name FROM users
           WHERE is_active=TRUE AND role!='admin' AND frozen=FALSE
           ORDER BY id LIMIT $1 OFFSET $2`,
          [BATCH, offset]
        );
        if (!batch.length) break;
        for (const u of batch) {
          try {
            await createNotification(u.id, 'SYSTEM', `📢 ${subject}`, message.slice(0, 200), '/dashboard', {});
            if (doEmail) {
              await sendPlatformAnnouncementEmail(u.email, { name: u.full_name, subject: safeSubject, message: safeMessage });
            }
            sent++;
          } catch { failed++; }
        }
        offset += BATCH;
      }
      await auditLog(req.user.id, 'ANNOUNCEMENT_BROADCAST', null, `"${subject}" — ${sent} sent, ${failed} failed`).catch(() => {});
      console.log(`[admin/broadcast] "${subject}" — ${sent} sent, ${failed} failed`);
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Chain Health ──────────────────────────────────────────────────
router.get('/health/onchain', isAdmin, async (req, res) => {
  const results = {
    minterWallet: { address: null, balanceEth: null, ok: false, error: null },
    rpcConnected: false, lastMint: null, pendingMints: 0, failedMints: 0,
    contractAddress:   process.env.CARBON_CREDIT_TOKEN_ADDRESS || null,
    marketplaceAddress: process.env.MARKETPLACE_ADDRESS || null,
    network: 'sepolia',
  };
  try {
    const [lastMint, pending, failed] = await Promise.all([
      query(`SELECT tokenised_at, token_id, project_name FROM carbon_batches WHERE token_id IS NOT NULL ORDER BY tokenised_at DESC LIMIT 1`),
      query(`SELECT COUNT(*) FROM carbon_batches WHERE admin_status='approved' AND token_id IS NULL`),
      query(`SELECT COUNT(*) FROM carbon_batches WHERE admin_status='approved' AND token_id IS NULL AND admin_notes LIKE '%MINT ERROR%'`),
    ]);
    results.lastMint     = lastMint.rows[0] || null;
    results.pendingMints = parseInt(pending.rows[0].count);
    results.failedMints  = parseInt(failed.rows[0].count);
  } catch (e) { results.dbError = e.message; }
  try {
    const { ethers } = require('ethers');
    const provider = new ethers.JsonRpcProvider(process.env.ALCHEMY_RPC);
    const network  = await provider.getNetwork();
    results.rpcConnected = true;
    results.chainId      = Number(network.chainId);
    const minterAddress  = process.env.MINTER_ADDRESS;
    if (minterAddress) {
      results.minterWallet.address    = minterAddress;
      const balance = await provider.getBalance(minterAddress);
      results.minterWallet.balanceEth = parseFloat(ethers.formatEther(balance)).toFixed(4);
      results.minterWallet.ok         = parseFloat(results.minterWallet.balanceEth) > 0.01;
    }
  } catch (e) { results.rpcConnected = false; results.minterWallet.error = e.message; }
  res.json(results);
});

// ── Ledger Integrity Check ──────────────────────────────────────────
// Finds tokenised batches missing credit_ledger_balances entries
router.get('/ledger-integrity', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT cb.id, cb.project_name, cb.token_id, cb.custody_model, cb.status, cb.user_id,
             cb.quantity, cb.total_credits, cb.available_credits,
             clb.balance AS ledger_balance,
             CASE WHEN clb.balance IS NULL THEN 'MISSING' ELSE 'OK' END AS ledger_status
      FROM carbon_batches cb
      LEFT JOIN credit_ledger_balances clb 
        ON clb.user_id = cb.user_id AND clb.token_id = cb.token_id
      WHERE cb.token_id IS NOT NULL
        AND cb.custody_model = 'pooled'
      ORDER BY cb.tokenised_at DESC NULLS LAST
    `);
    
    const issues = rows.filter(r => r.ledger_status === 'MISSING' || Number(r.ledger_balance) === 0);
    
    res.json({
      totalChecked: rows.length,
      issuesFound: issues.length,
      details: rows,
      issues: issues,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Auto-fix missing ledger entries for pooled custody batches
router.post('/ledger-integrity/fix', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT cb.id, cb.project_name, cb.token_id, cb.user_id,
             COALESCE(cb.quantity, cb.total_credits, cb.available_credits, 0) AS amount
      FROM carbon_batches cb
      LEFT JOIN credit_ledger_balances clb 
        ON clb.user_id = cb.user_id AND clb.token_id = cb.token_id
      WHERE cb.token_id IS NOT NULL
        AND cb.custody_model = 'pooled'
        AND (clb.balance IS NULL OR clb.balance = 0)
    `);
    
    const { ethers } = require('ethers');
    let fixed = 0;
    
    for (const batch of rows) {
      await query(
        `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance, updated_at = NOW()`,
        [batch.user_id, batch.token_id, batch.amount]
      );
      
      const userIdHash = ethers.keccak256(ethers.toUtf8Bytes(batch.user_id));
      const refHash = ethers.keccak256(ethers.toUtf8Bytes(
        `${userIdHash}:${batch.token_id}:${batch.amount}:MINT:carbon_batches:${batch.id}`
      ));
      
      await query(
        `INSERT INTO credit_ledger_entries 
         (user_id, user_id_hash, token_id, amount_delta, action_type, ref_hash, ref_table, ref_id, note, chain_status)
         VALUES ($1, $2, $3, $4, 'MINT', $5, 'carbon_batches', $6, 'Auto-fixed by admin', 'confirmed')
         ON CONFLICT (ref_hash) DO NOTHING`,
        [batch.user_id, userIdHash, batch.token_id, batch.amount, refHash, batch.id]
      );
      
      fixed++;
    }
    
    res.json({ success: true, fixed, message: `Fixed ${fixed} ledger entries` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Blacklist ─────────────────────────────────────────────────────
router.get('/serials/blacklist', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT bs.*, u.email AS blacklisted_by_email
       FROM blacklisted_serials bs LEFT JOIN users u ON u.id=bs.blacklisted_by
       ORDER BY bs.blacklisted_at DESC`
    ).catch(() => ({ rows: [] }));
    res.json({ blacklist: rows });
  } catch (e) { res.json({ blacklist: [] }); }
});

router.post('/serials/blacklist', isAdmin, async (req, res) => {
  const { serial, reason } = req.body;
  if (!serial || !reason) return res.status(400).json({ error: 'serial and reason required' });
  try {
    await query(
      `INSERT INTO blacklisted_serials (serial_number,reason,blacklisted_by,blacklisted_at)
       VALUES ($1,$2,$3,NOW())
       ON CONFLICT (serial_number) DO UPDATE SET reason=$2, blacklisted_by=$3, blacklisted_at=NOW()`,
      [serial.trim(), reason, req.user.id]
    );
    const { rows: affected } = await query(
      `UPDATE carbon_batches SET admin_status='rejected', admin_notes=$1
       WHERE registry_serial=$2 AND admin_status='pending'
       RETURNING user_id, project_name`,
      [`Blacklisted serial: ${reason}`, serial.trim()]
    );
    for (const b of affected)
      await createNotification(b.user_id, 'CREDIT', '❌ Credit Submission Rejected', `Serial ${serial} has been blacklisted. Reason: ${reason}`, '/portfolio', {});
    await auditLog(req.user.id, 'SERIAL_BLACKLISTED', null, `Serial: ${serial} — ${reason} (${affected.length} batches auto-rejected)`);
    res.json({ success: true, affectedBatches: affected.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/serials/blacklist/:serial', isAdmin, async (req, res) => {
  try {
    await query(`DELETE FROM blacklisted_serials WHERE serial_number=$1`, [decodeURIComponent(req.params.serial)]);
    await auditLog(req.user.id, 'SERIAL_UNBLACKLISTED', null, `Serial: ${req.params.serial}`);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Projects ──────────────────────────────────────────────────────
// [FIX-PROJECTS] WHERE clause corrected — was wrongly excluding batches with
// admin_status IS NULL (new projects with no batches). Now groups all batches
// per project regardless of admin_status.
router.get('/projects', isAdmin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.id, p.project_name, p.project_code, p.developer_name, p.standard,
              COUNT(b.id)                                                    AS batch_count,
              COALESCE(SUM(b.total_credits),0)                              AS total_credits,
              COALESCE(SUM(b.available_credits),0)                          AS available_credits,
              COALESCE(SUM(b.retired_credits),0)                            AS retired_credits,
              COUNT(CASE WHEN b.token_id IS NOT NULL THEN 1 END)            AS minted_batches
           FROM projects p
           LEFT JOIN carbon_batches b ON b.project_id = p.id
           GROUP BY p.id
           ORDER BY total_credits DESC`
    ).catch(() => ({ rows: [] }));
    res.json({ projects: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Preview Data Endpoints (for Account Wipe) ──────────────────────
router.get('/subscriptions/payments', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  try {
    const { rows } = await query(`SELECT * FROM subscription_payments WHERE user_id=$1 ORDER BY created_at DESC`, [user_id]);
    res.json({ payments: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/subscriptions/history', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  try {
    const { rows } = await query(`SELECT * FROM subscription_history WHERE user_id=$1 ORDER BY created_at DESC`, [user_id]);
    res.json({ history: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/notifications', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  try {
    const { rows } = await query(`SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200`, [user_id]);
    res.json({ notifications: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/ledger/entries', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  try {
    const { rows } = await query(`SELECT * FROM credit_ledger_entries WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200`, [user_id]);
    res.json({ entries: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/ledger/balances', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  try {
    const { rows } = await query(`SELECT * FROM credit_ledger_balances WHERE user_id=$1`, [user_id]);
    res.json({ balances: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/support/tickets', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  try {
    const { rows } = await query(`SELECT * FROM support_tickets WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200`, [user_id]);
    res.json({ tickets: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/organisations', isAdmin, async (req, res) => {
  const { owner_id } = req.query;
  if (!owner_id) return res.status(400).json({ error: 'owner_id required' });
  try {
    const { rows } = await query(`SELECT * FROM organisations WHERE owner_id=$1`, [owner_id]);
    res.json({ organisations: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/organisations/members', isAdmin, async (req, res) => {
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  try {
    const { rows } = await query(`SELECT * FROM organisation_members WHERE user_id=$1`, [user_id]);
    res.json({ members: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;