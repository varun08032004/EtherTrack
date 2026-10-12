// ─────────────────────────────────────────────────────────────────────────────
// routes/support.js — EtherTrack Support Widget Backend
// ─────────────────────────────────────────────────────────────────────────────
// Uses the same db/pool.js (safeQuery/withTransaction) as the rest of the app —
// no separate SDK, just plain Postgres via `pg`, matching every other route.
//
// Endpoints:
//   POST  /api/support/tickets         — submit a new ticket (optionalAuth — works logged-out too)
//   GET   /api/support/tickets         — list tickets (admin)
//   PATCH /api/support/tickets/:id     — update ticket status/notes (admin)
//   POST  /api/support/feedback        — log 👍/👎 on a KB answer (optionalAuth)
//   POST  /api/support/unanswered      — log a query Ethi couldn't answer (optionalAuth)
//   GET   /api/support/analytics       — dashboard summary (admin)
//
// Wire into server.js:
//   const supportRoutes = require('./routes/support');
//   app.use('/api/support', supportRoutes);
//   // ⚠️ Remove the old line: app.use('/api/support', userRoutes);
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { safeQuery } = require('../db/pool');
const { sendNewTicketInternalAlert, sendSupportTicketReceivedEmail, sendTicketReplyEmail } = require('../services/email');
const { authenticate, optionalAuth, requireRole } = require('../middleware/auth');
const { assetActionLimiter, supportTicketCreateLimiter, supportTicketReplyLimiter, supportKBSearchLimiter } = require('../middleware/rateLimit');
const { emitToUser, emitToOrg, emitToSupport } = require('../services/socketServer');
const csvKB = require('../services/csvKnowledgeBase');
const { analyzeSentiment, analyzeTicketSentiment, getSentimentTrend } = require('../services/sentimentAnalysis');
const { supportSanitizers } = require('../middleware/sanitize');
const multer = require('multer');
const { uploadAttachment, validateFile, MAX_FILE_SIZE } = require('../services/attachmentUpload');
const slack = require('../services/slack');
const ticketRouter = require('../services/ticketRouting');
const { generateTags } = require('../services/autoTagging');

// Multer config for memory storage (files processed in memory before IPFS)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 5
  },
  fileFilter: (req, file, cb) => {
    const validation = validateFile(file);
    if (validation.valid) {
      cb(null, true);
    } else {
      cb(new Error(validation.errors.join(', ')), false);
    }
  }
});

const requireAdmin = requireRole('admin', 'superadmin');

function generateTicketNumber() {
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `ET-${rand}`;
}

function isValidEmail(email) {
  return /\S+@\S+\.\S+/.test(email || '');
}

function calculateSLA(priority) {
  const slaMap = {
    critical: { firstResponse: 1, resolution: 4 },
    urgent: { firstResponse: 2, resolution: 8 },
    high: { firstResponse: 4, resolution: 24 },
    normal: { firstResponse: 8, resolution: 48 },
    low: { firstResponse: 24, resolution: 120 }
  };
  const sla = slaMap[priority] || slaMap.normal;
  const now = new Date();
  const firstResponseDue = new Date(now.getTime() + sla.firstResponse * 60 * 60 * 1000);
  const resolutionDue = new Date(now.getTime() + sla.resolution * 60 * 60 * 1000);
  return { firstResponseDue, resolutionDue };
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/support/tickets — submit a new ticket. Uses optionalAuth: if a
// valid session cookie/token exists, req.user is populated (so we can record
// user_id); if not, the request still proceeds for anonymous visitors.
// ─────────────────────────────────────────────────────────────────────────────
router.post('/tickets', optionalAuth, supportTicketCreateLimiter, supportSanitizers.createTicket, async (req, res) => {
  try {
    const { name, email, subject, message, page } = req.body;
    const userId = req.user?.id || null; // present if logged in, null otherwise

    if (!name || !email || !message) {
      return res.status(400).json({ error: 'name, email, and message are required' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const ticketNumber = generateTicketNumber();

    const { rows } = await safeQuery(
      `INSERT INTO support_tickets
         (ticket_number, name, email, subject, message, page, user_id, status, priority, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'open', 'normal', 'chat_widget')
       RETURNING id, ticket_number, status, created_at`,
      [
        ticketNumber,
        name.trim(),
        email.trim().toLowerCase(),
        (subject || '').trim() || null,
        message.trim(),
        page || null,
        userId,
      ]
    );

    const ticket = rows[0];

    // Fire-and-forget emails — never block the response on email delivery
    sendTicketNotificationEmail({ ...ticket, name, email, subject, message, page }).catch((e) =>
      console.error('[support/tickets] Email notification failed:', e.message)
    );
    sendUserConfirmationEmail({ ...ticket, name, email }).catch((e) =>
      console.error('[support/tickets] User confirmation email failed:', e.message)
    );

    return res.status(201).json({
      ticketId: ticket.ticket_number,
      id: ticket.id,
      status: ticket.status,
      createdAt: ticket.created_at,
    });
  } catch (err) {
    console.error('[support/tickets POST] Error:', err.message);
    return res.status(500).json({ error: 'Failed to create ticket' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/support/tickets — list tickets (admin dashboard)
// Query: ?status=open&search=...&page=1&limit=20
// ─────────────────────────────────────────────────────────────────────────────
router.get('/tickets', authenticate, requireAdmin, async (req, res) => {
  try {
    const { status, search } = req.query;
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(100, parseInt(req.query.limit, 10) || 20);
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];
    const params = [];

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(ticket_number ILIKE $${idx} OR email ILIKE $${idx} OR name ILIKE $${idx})`
      );
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await safeQuery(
      `SELECT COUNT(*) AS total FROM support_tickets ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].total, 10);

    params.push(limitNum, offset);
    const { rows } = await safeQuery(
      `SELECT * FROM support_tickets ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    // Add sentiment analysis to each ticket
    const ticketsWithSentiment = rows.map(ticket => ({
      ...ticket,
      ...analyzeSentiment(`${ticket.subject || ''} ${ticket.message || ''}`)
    }));

    return res.json({
      tickets: ticketsWithSentiment,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    });
  } catch (err) {
    console.error('[support/tickets GET] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch tickets' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/support/tickets/:id — update status/notes (admin)
// Body: { status?, priority?, adminNotes?, assignedTo? }
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/tickets/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, priority, adminNotes, assignedTo } = req.body;

    const sets = [];
    const params = [];

    if (status) {
      const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: `status must be one of: ${validStatuses.join(', ')}` });
      }
      params.push(status);
      sets.push(`status = $${params.length}`);
      if (status === 'resolved' || status === 'closed') {
        sets.push(`resolved_at = now()`);
      }
    }
    if (priority) {
      params.push(priority);
      sets.push(`priority = $${params.length}`);
    }
    if (adminNotes !== undefined) {
      params.push(adminNotes);
      sets.push(`admin_notes = $${params.length}`);
    }
    if (assignedTo !== undefined) {
      params.push(assignedTo);
      sets.push(`assigned_to = $${params.length}`);
    }

    if (sets.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    params.push(id);
    const { rows } = await safeQuery(
      `UPDATE support_tickets SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );

    if (!rows[0]) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const updatedTicket = rows[0];
    
    // Send email notifications on status changes
    if (status && status !== ticket.status) {
      const ticketUrl = `${process.env.FRONTEND_URL || 'https://ethertrackapp.vercel.app'}/support/tickets/${updatedTicket.id}`;
      
      if (status === 'resolved') {
        sendSupportTicketResolvedEmail(ticket.email, {
          name: ticket.name,
          ticketNumber: ticket.ticket_number,
          resolutionMessage: adminNotes || 'Your issue has been resolved.',
          ratingUrl: `${process.env.FRONTEND_URL || 'https://ethertrackapp.vercel.app'}/support/tickets/${updatedTicket.id}/rate`
        }).catch(e => console.error('[support/tickets] Resolved email failed:', e.message));
      } else if (status === 'closed') {
        sendSupportTicketClosedEmail(ticket.email, {
          name: ticket.name,
          ticketNumber: ticket.ticket_number,
          adminNote: adminNotes || '',
          ticketUrl
        }).catch(e => console.error('[support/tickets] Closed email failed:', e.message));
      }
    }

    return res.json({ ticket: updatedTicket });
  } catch (err) {
    console.error('[support/tickets PATCH] Error:', err.message);
    return res.status(500).json({ error: 'Failed to update ticket' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/support/feedback — log 👍/👎 on a KB answer
// ─────────────────────────────────────────────────────────────────────────────
router.post('/feedback', optionalAuth, assetActionLimiter, supportSanitizers.feedback, async (req, res) => {
  try {
    const { topicId, topicQuestion, helpful, page, userQuery } = req.body;
    const userId = req.user?.id || null;

    if (!topicId || typeof helpful !== 'boolean') {
      return res.status(400).json({ error: 'topicId and helpful (boolean) are required' });
    }

    await safeQuery(
      `INSERT INTO support_feedback (topic_id, topic_question, helpful, page, user_id, user_query)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [topicId, topicQuestion || null, helpful, page || null, userId, userQuery || null]
    );

    return res.status(201).json({ success: true });
  } catch (err) {
    console.error('[support/feedback] Error:', err.message);
    return res.status(500).json({ error: 'Failed to log feedback' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/support/unanswered — log a query Ethi couldn't answer
// ─────────────────────────────────────────────────────────────────────────────
router.post('/unanswered', optionalAuth, assetActionLimiter, supportSanitizers.unanswered, async (req, res) => {
  try {
    const { query, page } = req.body;
    const userId = req.user?.id || null;

    if (!query) {
      return res.status(400).json({ error: 'query is required' });
    }

    await safeQuery(
      `INSERT INTO support_unanswered (query, page, user_id) VALUES ($1, $2, $3)`,
      [query.trim(), page || null, userId]
    );

    return res.status(201).json({ success: true });
  } catch (err) {
    console.error('[support/unanswered] Error:', err.message);
    return res.status(500).json({ error: 'Failed to log query' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/support/analytics — dashboard summary (admin)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/analytics', authenticate, requireAdmin, async (req, res) => {
  try {
    const ticketCountsResult = await safeQuery(
      `SELECT status, COUNT(*) AS count FROM support_tickets GROUP BY status`
    );
    const ticketCounts = {};
    let totalTickets = 0;
    ticketCountsResult.rows.forEach((r) => {
      ticketCounts[r.status] = parseInt(r.count, 10);
      totalTickets += parseInt(r.count, 10);
    });

    const feedbackResult = await safeQuery(
      `SELECT topic_id, topic_question,
              COUNT(*) FILTER (WHERE helpful = true)  AS helpful,
              COUNT(*) FILTER (WHERE helpful = false) AS unhelpful
       FROM support_feedback
       GROUP BY topic_id, topic_question
       ORDER BY unhelpful DESC
       LIMIT 20`
    );
    const topicStats = feedbackResult.rows.map((r) => ({
      topicId: r.topic_id,
      question: r.topic_question,
      helpful: parseInt(r.helpful, 10),
      unhelpful: parseInt(r.unhelpful, 10),
    }));

    const totalFeedbackResult = await safeQuery(`SELECT COUNT(*) AS total FROM support_feedback`);
    const totalFeedback = parseInt(totalFeedbackResult.rows[0].total, 10);

    const unansweredResult = await safeQuery(
      `SELECT lower(trim(query)) AS norm_query, COUNT(*) AS count
       FROM support_unanswered
       WHERE created_at > now() - interval '90 days'
       GROUP BY norm_query
       ORDER BY count DESC
       LIMIT 20`
    );
    const topUnanswered = unansweredResult.rows.map((r) => ({
      query: r.norm_query,
      count: parseInt(r.count, 10),
    }));

    // ════════════════════════════════════════════════════════════════════════════
    // KB GAP ANALYSIS — Enhanced analytics
    // ════════════════════════════════════════════════════════════════════════════
    
    // KB Coverage: Which KB articles are most/least helpful
    const kbCoverageResult = await safeQuery(`
      SELECT 
        kb.id, kb.question, kb.module_label, kb.module_icon,
        COUNT(sf.id) as feedback_count,
        COUNT(sf.id) FILTER (WHERE sf.helpful = true) as helpful,
        COUNT(sf.id) FILTER (WHERE sf.helpful = false) as unhelpful,
        ROUND(
          COUNT(sf.id) FILTER (WHERE sf.helpful = true)::numeric / 
          NULLIF(COUNT(sf.id), 0) * 100, 1
        ) as helpful_pct
      FROM knowledge_base kb
      LEFT JOIN support_feedback sf ON sf.topic_id = kb.id
      GROUP BY kb.id, kb.question, kb.module_label, kb.module_icon
      ORDER BY helpful_pct ASC NULLS FIRST, feedback_count DESC
    `);
    const kbCoverage = kbCoverageResult.rows.map(r => ({
      ...r,
      feedbackCount: parseInt(r.feedback_count),
      helpful: parseInt(r.helpful),
      unhelpful: parseInt(r.unhelpful),
      helpfulPct: r.helpful_pct ? parseFloat(r.helpful_pct) : null
    }));

    // Unanswered queries grouped by category/page
    const unansweredByCategory = await safeQuery(`
      SELECT 
        su.page,
        COUNT(DISTINCT lower(trim(su.query))) as unique_queries,
        COUNT(*) as total_occurrences
      FROM support_unanswered su
      WHERE su.created_at > now() - interval '90 days'
      GROUP BY su.page
      ORDER BY unique_queries DESC
    `);

    // Tickets with no KB match (potential new articles)
    const ticketsNoKbMatch = await safeQuery(`
      SELECT 
        st.id, st.ticket_number, st.subject, st.message, st.page, st.created_at,
        st.priority, st.status
      FROM support_tickets st
      WHERE st.created_at > now() - interval '30 days'
        AND st.status NOT IN ('resolved', 'closed')
        AND NOT EXISTS (
          SELECT 1 FROM support_feedback sf 
          WHERE sf.topic_id IN (SELECT id FROM knowledge_base)
            AND sf.page = st.page
        )
      ORDER BY st.created_at DESC
      LIMIT 50
    `);

    // KB Article Suggestions based on ticket patterns
    const kbSuggestions = await safeQuery(`
      SELECT 
        lower(trim(su.query)) as suggested_topic,
        COUNT(*) as request_count,
        su.page,
        ARRAY_AGG(DISTINCT st.ticket_number) as related_tickets
      FROM support_unanswered su
      LEFT JOIN support_tickets st ON st.page = su.page AND st.created_at > now() - interval '30 days'
      WHERE su.created_at > now() - interval '90 days'
      GROUP BY lower(trim(su.query)), su.page
      HAVING COUNT(*) >= 3
      ORDER BY request_count DESC
      LIMIT 20
    `);

    // Feedback Sentiment Trend
    const feedbackTrend = await safeQuery(`
      SELECT 
        DATE_TRUNC('week', sf.created_at) as week,
        COUNT(*) FILTER (WHERE sf.helpful = true) as helpful,
        COUNT(*) FILTER (WHERE sf.helpful = false) as unhelpful,
        ROUND(
          COUNT(*) FILTER (WHERE sf.helpful = true)::numeric / 
          NULLIF(COUNT(*), 0) * 100, 1
        ) as helpful_pct
      FROM support_feedback sf
      WHERE sf.created_at > now() - interval '12 weeks'
      GROUP BY week
      ORDER BY week
    `);

    // Ticket-to-KB Ratio (how many tickets per KB article)
    const kbStats = await safeQuery(`
      SELECT 
        COUNT(DISTINCT kb.id) as total_articles,
        COUNT(DISTINCT sf.topic_id) as articles_with_feedback,
        COUNT(DISTINCT su.page) as pages_with_unanswered,
        (
          SELECT COUNT(*) FROM support_tickets 
          WHERE created_at > now() - interval '30 days'
        ) as tickets_last_30d
      FROM knowledge_base kb
      LEFT JOIN support_feedback sf ON sf.topic_id = kb.id
      LEFT JOIN support_unanswered su ON su.page IS NOT NULL
    `);

    return res.json({
      ticketCounts,
      totalTickets,
      topicStats,
      topUnanswered,
      totalFeedback,
      // New KB Gap Analytics
      kbCoverage,
      unansweredByCategory: unansweredByCategory.rows,
      ticketsNoKbMatch: ticketsNoKbMatch.rows,
      kbSuggestions: kbSuggestions.rows,
      feedbackTrend: feedbackTrend.rows,
      kbStats: kbStats.rows[0]
    });
  } catch (err) {
    console.error('[support/analytics] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/support/tickets/:id — get ticket detail with replies (admin/user)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/tickets/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
    
    const ticketResult = await safeQuery(
      `SELECT * FROM support_tickets WHERE id = $1`,
      [id]
    );
    
    if (!ticketResult.rows[0]) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    const ticket = ticketResult.rows[0];
    
    // Check access - users can only see their own tickets
    if (!isAdmin && ticket.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    // Get replies
    const repliesResult = await safeQuery(
      `SELECT r.*, u.full_name as user_name, u.email as user_email
       FROM support_ticket_replies r
       LEFT JOIN users u ON r.user_id = u.id
       WHERE r.ticket_id = $1
       ORDER BY r.created_at ASC`,
      [id]
    );
    
    // Get attachments
    const attachmentsResult = await safeQuery(
      `SELECT a.*, u.full_name as uploaded_by_name
       FROM support_ticket_attachments a
       LEFT JOIN users u ON a.uploaded_by = u.id
       WHERE a.ticket_id = $1
       ORDER BY a.created_at ASC`,
      [id]
    );
    
    // Get chat context if available
    const chatContext = ticket.chat_context || {};
    
    return res.json({
      ticket,
      replies: repliesResult.rows,
      attachments: attachmentsResult.rows,
      chatContext,
      slaStatus: ticket.sla_due_at ? (
        ticket.status === 'resolved' || ticket.status === 'closed' ? 'met' :
        new Date(ticket.sla_due_at) < new Date() ? 'breached' :
        new Date(ticket.sla_due_at) < new Date(Date.now() + 2 * 60 * 60 * 1000) ? 'at_risk' : 'on_track'
      ) : 'no_sla'
    });
  } catch (err) {
    console.error('[support/tickets/:id GET] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch ticket' });
  }
});

// ════════════════════════════════════════════════════════════════════════════════
// GET /api/support/tickets/:id/customer-context — Customer 360 context (admin)
// ════════════════════════════════════════════════════════════════════════════════
router.get('/tickets/:id/customer-context', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const { id } = req.params;
    
    const ticketResult = await safeQuery(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
    if (!ticketResult.rows[0]) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    const ticket = ticketResult.rows[0];
    const userId = ticket.user_id;
    
    if (!userId) {
      return res.json({ 
        user: { id: null, email: ticket.email, name: ticket.name, anonymous: true },
        profile: null,
        kyc: null,
        wallet: null,
        subscription: null,
        portfolio: null,
        recentTickets: [],
        recentTrades: [],
        recentActivity: []
      });
    }
    
    // Fetch comprehensive user data in parallel
    const [
      userResult,
      profileResult,
      kycResult,
      walletResult,
      subscriptionResult,
      portfolioResult,
      ticketsResult,
      tradesResult,
      activityResult
    ] = await Promise.all([
      safeQuery(`SELECT id, email, full_name, company_name, role, is_active, created_at, last_login, kyc_status, wallet_address FROM users WHERE id = $1`, [userId]),
      safeQuery(`SELECT * FROM user_profiles WHERE user_id = $1`, [userId]).catch(() => ({ rows: [] })),
      safeQuery(`SELECT status, tier, submitted_at, verified_at, expiry_at FROM users WHERE id = $1`, [userId]),
      safeQuery(`SELECT address, balance, eth_balance, created_at FROM wallet_balances WHERE user_id = $1`, [userId]).catch(() => ({ rows: [{}] })),
      safeQuery(`SELECT plan, cycle, status, renewal_date FROM user_subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [userId]).catch(() => ({ rows: [{}] })),
      safeQuery(`SELECT * FROM user_portfolio_summary WHERE user_id = $1`, [userId]).catch(() => ({ rows: [{}] })),
      safeQuery(`SELECT * FROM support_tickets WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`, [userId]),
      safeQuery(`SELECT * FROM trades WHERE buyer_id = $1 OR seller_id = $1 ORDER BY created_at DESC LIMIT 10`, [userId]).catch(() => ({ rows: [] })),
      safeQuery(`SELECT action, entity, created_at, metadata FROM audit_log WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [userId]).catch(() => ({ rows: [] }))
    ]);
    
    const user = userResult.rows[0];
    const profile = profileResult.rows[0] || {};
    const kyc = { status: user?.kyc_status, tier: user?.kyc_tier, submittedAt: user?.kyc_submitted_at, verifiedAt: user?.kyc_verified_at, expiryAt: user?.kyc_expires_at };
    const wallet = walletResult.rows[0] || {};
    const subscription = subscriptionResult.rows[0] || {};
    const portfolio = portfolioResult.rows[0] || {};
    const recentTickets = ticketsResult.rows.map(t => ({ id: t.id, ticketNumber: t.ticket_number, subject: t.subject, status: t.status, createdAt: t.created_at, priority: t.priority }));
    const recentTrades = tradesResult.rows.map(t => ({ id: t.id, type: t.buyer_id === userId ? 'buy' : 'sell', project: t.project_name, quantity: t.quantity, price: t.price_per_credit_inr, status: t.status, createdAt: t.created_at }));
    const recentActivity = activityResult.rows.map(a => ({ action: a.action, entity: a.entity, createdAt: a.created_at, metadata: a.metadata }));
    
    return res.json({
      user: user ? { id: user.id, email: user.email, name: user.full_name, company: user.company_name, role: user.role, isActive: user.is_active, createdAt: user.created_at, lastLogin: user.last_login } : null,
      profile: { phone: profile.phone, timezone: profile.timezone, language: profile.language, notifications: profile.notification_preferences },
      kyc,
      wallet: { address: wallet.address, balance: wallet.balance, ethBalance: wallet.eth_balance, createdAt: wallet.created_at },
      subscription: { plan: subscription.plan, cycle: subscription.cycle, status: subscription.status, renewalDate: subscription.renewal_date },
      portfolio: { totalValue: portfolio.total_value, creditsHeld: portfolio.credits_held, creditsListed: portfolio.credits_listed, pnl: portfolio.pnl },
      recentTickets,
      recentTrades,
      recentActivity
    });
  } catch (err) {
    console.error('[support/tickets/:id/customer-context] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch customer context' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/support/my-tickets — user's own tickets
// ─────────────────────────────────────────────────────────────────────────────
router.get('/my-tickets', authenticate, async (req, res) => {
  try {
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(50, parseInt(req.query.limit, 10) || 10);
    const offset = (pageNum - 1) * limitNum;
    const { status } = req.query;
    
    const conditions = [`user_id = $1`];
    const params = [req.user.id];
    
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    
    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    
    const countResult = await safeQuery(
      `SELECT COUNT(*) AS total FROM support_tickets ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].total, 10);
    
    params.push(limitNum, offset);
    const { rows } = await safeQuery(
      `SELECT * FROM support_tickets ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    
    return res.json({
      tickets: rows,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    });
  } catch (err) {
    console.error('[support/my-tickets] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch tickets' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/support/tickets/:id/replies — add reply to ticket (admin/user)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/tickets/:id/replies', authenticate, supportTicketReplyLimiter, supportSanitizers.reply, async (req, res) => {
  try {
    const { id } = req.params;
    const { message, metadata = {} } = req.body;
    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
    
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }
    
    const ticketResult = await safeQuery(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
    if (!ticketResult.rows[0]) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    const ticket = ticketResult.rows[0];
    
    // Check access
    if (!isAdmin && ticket.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    // Prevent replies on closed tickets (unless admin)
    if (ticket.status === 'closed' && !isAdmin) {
      return res.status(400).json({ error: 'Cannot reply to closed ticket' });
    }
    
    const { rows } = await safeQuery(
      `INSERT INTO support_ticket_replies (ticket_id, user_id, is_admin, message, metadata)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, isAdmin ? null : req.user.id, isAdmin, message.trim(), JSON.stringify(metadata)]
    );
    
    const reply = rows[0];
    
    // Update ticket status and SLA tracking
    const updates = [];
    const updateParams = [id];
    
    if (!isAdmin && ticket.status === 'open') {
      updates.push(`status = 'in_progress'`);
    }
    if (isAdmin && ticket.status === 'open') {
      updates.push(`status = 'in_progress'`);
    }
    if (!ticket.first_response_at) {
      updates.push(`first_response_at = now()`);
    }
    
    if (updates.length > 0) {
      await safeQuery(
        `UPDATE support_tickets SET ${updates.join(', ')} WHERE id = $1`,
        [id]
      );
    }
    
    // Send real-time notification
    const notifyUserId = isAdmin ? ticket.user_id : null; // notify user if admin replied
    const notifyOrgId = ticket.org_id || null; // notify org admins if user replied
    
    if (notifyUserId) {
      emitToUser(notifyUserId, 'ticket:reply', {
        ticketId: ticket.ticket_number,
        ticketDbId: id,
        reply: { ...reply, user_name: req.user.full_name },
        fromAdmin: isAdmin
      });
    }
    
    if (notifyOrgId && isAdmin) {
      emitToOrg(notifyOrgId, 'ticket:reply', {
        ticketId: ticket.ticket_number,
        ticketDbId: id,
        reply: { ...reply, user_name: req.user.full_name },
        fromAdmin: isAdmin
      });
    }
    
// Send email notification
    if (isAdmin && ticket.email) {
      sendTicketReplyEmail(ticket.email, {
        name: ticket.name,
        ticketNumber: ticket.ticket_number,
        replyMessage: message,
        isAdmin: true
      }).catch(e => console.error('[support/tickets] Reply email failed:', e.message));
    }

    // Slack notification for ticket reply (fire-and-forget)
    slack.notifyTicketReply(ticket, reply, isAdmin).catch((e) =>
      console.error('[support/tickets] Slack reply notification failed:', e.message)
    );

    return res.status(201).json({ reply });
  } catch (err) {
    console.error('[support/tickets/:id/replies POST] Error:', err.message);
    return res.status(500).json({ error: 'Failed to add reply' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/support/tickets/:id/attachments — upload attachment (multipart)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/tickets/:id/attachments', authenticate, upload.array('files', 5), async (req, res) => {
  try {
    const { id } = req.params;
    const { replyId } = req.body;
    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
    const files = req.files || [];
    
    if (!files.length) {
      return res.status(400).json({ error: 'No files uploaded' });
    }
    
    const ticketResult = await safeQuery(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
    if (!ticketResult.rows[0]) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    const ticket = ticketResult.rows[0];
    if (!isAdmin && ticket.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const uploaded = [];
    for (const file of files) {
      try {
        const result = await uploadAttachment(file, {
          userId: req.user.id,
          ticketId: id,
          replyId: replyId || null,
          useIPFS: true
        });
        uploaded.push(result);
      } catch (err) {
        console.error('[attachmentUpload] Failed for file:', file.originalname, err.message);
        // Continue with other files
      }
    }
    
    if (!uploaded.length) {
      return res.status(500).json({ error: 'All file uploads failed' });
    }
    
    return res.status(201).json({ attachments: uploaded });
  } catch (err) {
    console.error('[support/tickets/:id/attachments POST] Error:', err.message);
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Failed to upload attachment' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/support/attachments/:filename/download — download attachment
// ─────────────────────────────────────────────────────────────────────────────
router.get('/attachments/:filename/download', async (req, res) => {
  try {
    const { filename } = req.params;
    const filePath = path.join(__dirname, '..', 'uploads', 'support', filename);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    res.download(filePath, filename);
  } catch (err) {
    console.error('[attachmentDownload] Error:', err.message);
    return res.status(500).json({ error: 'Failed to download file' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/support/tickets/with-context — create ticket with chat context
// ─────────────────────────────────────────────────────────────────────────────
router.post('/tickets/with-context', optionalAuth, supportTicketCreateLimiter, supportSanitizers.createTicket, async (req, res) => {
  try {
    const { name, email, subject, message, page, chatContext, priority = 'normal' } = req.body;
    const userId = req.user?.id || null;
    
    if (!name || !email || !message) {
      return res.status(400).json({ error: 'name, email, and message are required' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    
    const validPriorities = ['low', 'normal', 'high', 'urgent', 'critical'];
    const ticketPriority = validPriorities.includes(priority) ? priority : 'normal';
    const { firstResponseDue, resolutionDue } = calculateSLA(ticketPriority);
    
    const ticketNumber = generateTicketNumber();
    
    const { rows } = await safeQuery(
      `INSERT INTO support_tickets
         (ticket_number, name, email, subject, message, page, user_id, status, priority, source, sla_due_at, chat_context)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'open', $8, 'chat_widget', $9, $10)
       RETURNING id, ticket_number, status, created_at, sla_due_at`,
      [
        ticketNumber,
        name.trim(),
        email.trim().toLowerCase(),
        (subject || '').trim() || null,
        message.trim(),
        page || null,
        userId,
        ticketPriority,
        resolutionDue,
        JSON.stringify(chatContext || {})
      ]
    );
    
    const ticket = rows[0];
    
    // ════════════════════════════════════════════════════════════════════════════
    // SMART ROUTING — Auto-assign ticket based on rules
    // ═══════════════════════════════════════════════════════════════════════════
    let finalPriority = ticketPriority;
    let assignedTo = null;
    let assignedTags = [];
    let slaOverride = null;
    let autoReplyTemplateId = null;
    let routingRuleName = null;
    
    try {
      const routingResult = await ticketRouter.routeTicket({
        ...ticket,
        name,
        email,
        subject,
        message,
        page,
        priority: ticketPriority
      }, { userId });
      
      if (routingResult.matched) {
        routingRuleName = routingResult.ruleName;
        
        if (routingResult.assigneeId) {
          assignedTo = routingResult.assigneeId;
        } else if (routingResult.assigneeType === 'group' && routingResult.assigneeId) {
          const assignee = await ticketRouter.getRoundRobinAssignee(routingResult.assigneeId);
          if (assignee) assignedTo = assignee.id;
        } else if (routingResult.assigneeType === 'round_robin') {
          // Find a senior admin using round-robin
          const { rows: admins } = await safeQuery(`
            SELECT u.id FROM users u
            WHERE u.role IN ('admin', 'superadmin') AND u.is_active = true
            ORDER BY (
              SELECT COUNT(*) FROM support_tickets st 
              WHERE st.assigned_to = u.id 
                AND st.status NOT IN ('resolved', 'closed')
                AND st.created_at > NOW() - INTERVAL '7 days'
            ) ASC, u.id ASC
            LIMIT 1
          `);
          if (admins.length > 0) assignedTo = admins[0].id;
        }
        
        if (routingResult.priority) finalPriority = routingResult.priority;
        if (routingResult.tags) assignedTags = routingResult.tags;
        if (routingResult.slaOverride) slaOverride = routingResult.slaOverride;
        if (routingResult.autoReply) autoReplyTemplateId = routingResult.autoReply;
        
        // Log routing decision
        await safeQuery(`
          INSERT INTO support_routing_history (ticket_id, rule_id, rule_name, assignee_type, assignee_id, matched_conditions)
          VALUES ($1, $2, $3, $4, $5, $6)
        `, [ticket.id, routingResult.ruleId, routingRuleName, routingResult.assigneeType, assignedTo, JSON.stringify(routingResult.matchedConditions || {})]);
      }
    } catch (routingErr) {
      console.error('[TicketRouting] Error:', routingErr.message);
      // Don't fail ticket creation if routing fails
    }
    
    // Update ticket with routing results
    if (assignedTo || finalPriority !== ticketPriority || assignedTags.length > 0 || slaOverride) {
      const updates = [];
      const params = [ticket.id];
      let paramIdx = 1;
      
      if (assignedTo) {
        updates.push(`assigned_to = $${paramIdx++}`);
        params.push(assignedTo);
      }
      if (finalPriority !== ticketPriority) {
        updates.push(`priority = $${paramIdx++}`);
        params.push(finalPriority);
      }
      if (assignedTags.length > 0) {
        updates.push(`tags = COALESCE(tags, '{}') || $${paramIdx++}`);
        params.push(assignedTags);
      }
      if (slaOverride) {
        const newSlaDue = new Date(Date.now() + slaOverride * 60 * 60 * 1000);
        updates.push(`sla_due_at = $${paramIdx++}`);
        params.push(newSlaDue);
      }
      
if (updates.length > 0) {
        await safeQuery(
          `UPDATE support_tickets SET ${updates.join(', ')} WHERE id = $${paramIdx}`,
          params
        );
      }
    }
    
    // ═══════════════════════════════════════════════════════════════════════════════
    // AUTO-TAGGING — Generate tags from ticket content
    // ═══════════════════════════════════════════════════════════════════════════════
    let autoTags = [];
    try {
      // Get user context for better tagging
      let userContext = { subscriptionPlan: 'free', role: 'user' };
      if (userId) {
        const userResult = await safeQuery(
          `SELECT u.*, s.plan as subscription_plan 
           FROM users u
           LEFT JOIN user_subscriptions s ON s.user_id = u.id AND s.status = 'active'
           WHERE u.id = $1`,
          [userId]
        );
        if (userResult.rows[0]) {
          userContext = {
            subscriptionPlan: userResult.rows[0].subscription_plan || 'free',
            role: userResult.rows[0].role
          };
        }
      }
      
      // Combine ticket data for tagging
      const ticketForTagging = {
        ...ticket,
        name,
        email,
        subject,
        message,
        page,
        priority: finalPriority
      };
      
      autoTags = generateTags(ticketForTagging, userContext);
      
      // Combine routing tags with auto tags
      const allTags = [...new Set([...assignedTags, ...autoTags])];
      
      if (allTags.length > 0) {
        await safeQuery(
          `UPDATE support_tickets SET tags = COALESCE(tags, '{}') || $1 WHERE id = $2`,
          [allTags, ticket.id]
        );
      }
    } catch (taggingErr) {
      console.error('[AutoTagging] Error:', taggingErr.message);
    }
    
    // Real-time notification to admins
    emitToSupport('ticket:new', {
      ticketId: ticket.ticket_number,
      ticketDbId: ticket.id,
      name,
      email,
      subject: subject || '(no subject)',
      page: page || 'unknown',
      priority: finalPriority,
      message: message.substring(0, 200),
      chatContext: chatContext || {},
      assignedTo,
      routingRule: routingRuleName
    });
    
    // Slack notification (fire-and-forget)
    slack.notifyNewTicket({ ...ticket, name, email, subject, message, page, priority: finalPriority, assignedTo, routingRule: routingRuleName }).catch((e) =>
      console.error('[support/tickets] Slack notification failed:', e.message)
    );
    
    // Fire-and-forget emails
    sendTicketNotificationEmail({ ...ticket, name, email, subject, message, page, priority: ticketPriority }).catch((e) =>
      console.error('[support/tickets] Email notification failed:', e.message)
    );
    sendUserConfirmationEmail({ ...ticket, name, email }).catch((e) =>
      console.error('[support/tickets] User confirmation email failed:', e.message)
    );
    
    return res.status(201).json({
      ticketId: ticket.ticket_number,
      id: ticket.id,
      status: ticket.status,
      priority: ticketPriority,
      slaDueAt: ticket.sla_due_at,
      createdAt: ticket.created_at,
    });
  } catch (err) {
    console.error('[support/tickets/with-context POST] Error:', err.message);
    return res.status(500).json({ error: 'Failed to create ticket' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/support/tickets/:id/satisfaction — rate ticket resolution
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/tickets/:id/satisfaction', authenticate, supportSanitizers.satisfaction, async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, feedback } = req.body;
    
    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be 1-5' });
    }
    
    const ticketResult = await safeQuery(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
    if (!ticketResult.rows[0]) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    const ticket = ticketResult.rows[0];
    if (ticket.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    if (ticket.status !== 'resolved' && ticket.status !== 'closed') {
      return res.status(400).json({ error: 'Can only rate resolved/closed tickets' });
    }
    
    await safeQuery(
      `UPDATE support_tickets SET satisfaction_rating = $1, satisfaction_feedback = $2 WHERE id = $3`,
      [rating, feedback || null, id]
    );
    
    return res.json({ success: true });
  } catch (err) {
    console.error('[support/tickets/:id/satisfaction] Error:', err.message);
    return res.status(500).json({ error: 'Failed to submit rating' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/support/sla-config — get SLA configuration (admin)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/sla-config', authenticate, requireAdmin, async (req, res) => {
  try {
    const { rows } = await safeQuery(`SELECT * FROM support_sla_config ORDER BY 
      CASE priority 
        WHEN 'critical' THEN 1 
        WHEN 'urgent' THEN 2 
        WHEN 'high' THEN 3 
        WHEN 'normal' THEN 4 
        WHEN 'low' THEN 5 
      END`);
    return res.json({ slaConfig: rows });
  } catch (err) {
    console.error('[support/sla-config] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch SLA config' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/support/sla-config/:priority — update SLA config (admin)
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/sla-config/:priority', authenticate, requireAdmin, async (req, res) => {
  try {
    const { priority } = req.params;
    const { firstResponseHours, resolutionHours, escalationHours } = req.body;
    
    const validPriorities = ['critical', 'urgent', 'high', 'normal', 'low'];
    if (!validPriorities.includes(priority)) {
      return res.status(400).json({ error: 'Invalid priority' });
    }
    
    await safeQuery(
      `UPDATE support_sla_config 
       SET first_response_hours = $1, resolution_hours = $2, escalation_hours = $3, updated_at = now()
       WHERE priority = $4`,
      [firstResponseHours, resolutionHours, escalationHours, priority]
    );
    
    return res.json({ success: true });
  } catch (err) {
    console.error('[support/sla-config PATCH] Error:', err.message);
    return res.status(500).json({ error: 'Failed to update SLA config' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/support/kb-suggestions — get KB article suggestions for a query
// ─────────────────────────────────────────────────────────────────────────────
router.get('/kb-suggestions', optionalAuth, supportKBSearchLimiter, async (req, res) => {
  try {
    const { query, limit = 5, category } = req.query;
    if (!query || query.trim().length < 2) {
      return res.json({ suggestions: [] });
    }
    
    const results = csvKB.search(query, { 
      limit: parseInt(limit, 10), 
      category,
      minScore: 0.15 
    });
    
    const suggestions = results.map(r => ({
      id: r.id,
      question: r.question,
      answer: r.answer,
      category: r.category,
      keywords: r.keywords,
      tags: r.tags,
      score: Math.round(r.score * 100)
    }));
    
    return res.json({ suggestions });
  } catch (err) {
    console.error('[support/kb-suggestions] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch suggestions' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// CANNED RESPONSES — Admin quick replies
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/canned-responses', authenticate, requireAdmin, async (req, res) => {
  try {
    const { rows } = await safeQuery(
      `SELECT * FROM support_canned_responses WHERE is_active = true ORDER BY category, title`
    );
    return res.json({ responses: rows });
  } catch (err) {
    console.error('[support/canned-responses GET] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch canned responses' });
  }
});

router.post('/canned-responses', authenticate, requireAdmin, async (req, res) => {
  try {
    const { title, category, content, variables = [] } = req.body;
    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required' });
    }
    const { rows } = await safeQuery(
      `INSERT INTO support_canned_responses (title, category, content, variables, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [title, category || 'general', content, JSON.stringify(variables), req.user.id]
    );
    return res.status(201).json({ response: rows[0] });
  } catch (err) {
    console.error('[support/canned-responses POST] Error:', err.message);
    return res.status(500).json({ error: 'Failed to create canned response' });
  }
});

router.patch('/canned-responses/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, category, content, variables, isActive } = req.body;
    const sets = [];
    const params = [];
    if (title !== undefined) { params.push(title); sets.push(`title = $${params.length}`); }
    if (category !== undefined) { params.push(category); sets.push(`category = $${params.length}`); }
    if (content !== undefined) { params.push(content); sets.push(`content = $${params.length}`); }
    if (variables !== undefined) { params.push(JSON.stringify(variables)); sets.push(`variables = $${params.length}`); }
    if (isActive !== undefined) { params.push(isActive); sets.push(`is_active = $${params.length}`); }
    if (!sets.length) return res.status(400).json({ error: 'No fields to update' });
    params.push(id);
    const { rows } = await safeQuery(
      `UPDATE support_canned_responses SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return res.json({ response: rows[0] });
  } catch (err) {
    console.error('[support/canned-responses PATCH] Error:', err.message);
    return res.status(500).json({ error: 'Failed to update canned response' });
  }
});

router.delete('/canned-responses/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await safeQuery(`DELETE FROM support_canned_responses WHERE id = $1`, [req.params.id]);
    return res.json({ success: true });
  } catch (err) {
    console.error('[support/canned-responses DELETE] Error:', err.message);
    return res.status(500).json({ error: 'Failed to delete canned response' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// FULL-TEXT SEARCH — Conversations & tickets
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/search', authenticate, async (req, res) => {
  try {
    const { q, type = 'all', page = 1, limit = 20 } = req.query;
    if (!q || q.trim().length < 2) {
      return res.json({ results: [], total: 0 });
    }
    const searchTerm = q.trim();
    const offset = (Math.max(1, parseInt(page, 10)) - 1) * Math.min(50, parseInt(limit, 10));
    
    const conditions = [];
    const params = [searchTerm];
    
    // Build search query based on type
    let query = '';
    if (type === 'tickets' || type === 'all') {
      params.push(`%${searchTerm}%`);
      conditions.push(`(
        SELECT jsonb_build_object(
          'type', 'ticket',
          'id', t.id,
          'ticket_number', t.ticket_number,
          'subject', t.subject,
          'snippet', substring(t.message from position($${params.length} in t.message) for 200),
          'status', t.status,
          'created_at', t.created_at
        )
        FROM support_tickets t
        WHERE t.message ILIKE $${params.length}
           OR t.subject ILIKE $${params.length}
           OR t.ticket_number ILIKE $${params.length}
        LIMIT 20
      )`);
    }
    
    if (type === 'replies' || type === 'all') {
      params.push(`%${searchTerm}%`);
      conditions.push(`(
        SELECT jsonb_build_object(
          'type', 'reply',
          'id', r.id,
          'ticket_id', r.ticket_id,
          'snippet', substring(r.message from position($${params.length} in r.message) for 200),
          'is_admin', r.is_admin,
          'created_at', r.created_at
        )
        FROM support_ticket_replies r
        WHERE r.message ILIKE $${params.length}
        LIMIT 20
      )`);
    }
    
    if (type === 'kb' || type === 'all') {
      const kbResults = csvKB.search(searchTerm, { limit: 10 });
      return res.json({
        results: kbResults.map(r => ({
          type: 'kb',
          id: r.id,
          question: r.question,
          answer: r.answer.substring(0, 200),
          category: r.category,
          score: r.score
        })),
        total: kbResults.length
      });
    }
    
    if (!conditions.length) {
      return res.json({ results: [], total: 0 });
    }
    
    // Combine results
    const unionQuery = conditions.join(' UNION ALL ');
    const finalQuery = `
      SELECT * FROM (${unionQuery}) combined
      ORDER BY created_at DESC NULLS LAST
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;
    params.push(Math.min(50, parseInt(limit, 10)), offset);
    
    const { rows } = await safeQuery(finalQuery, params);
    return res.json({ results: rows, total: rows.length });
  } catch (err) {
    console.error('[support/search] Error:', err.message);
    return res.status(500).json({ error: 'Search failed' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// TICKET MERGING — Combine duplicate tickets
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/tickets/merge', authenticate, requireAdmin, async (req, res) => {
  try {
    const { sourceTicketIds, targetTicketId, reason } = req.body;
    if (!sourceTicketIds || !Array.isArray(sourceTicketIds) || sourceTicketIds.length < 1) {
      return res.status(400).json({ error: 'sourceTicketIds array required' });
    }
    if (!targetTicketId) {
      return res.status(400).json({ error: 'targetTicketId required' });
    }
    
    // Verify all tickets exist
    const placeholders = sourceTicketIds.map((_, i) => `$${i + 1}`).join(',');
    const { rows: sourceTickets } = await safeQuery(
      `SELECT id, ticket_number, user_id, email FROM support_tickets WHERE id IN (${placeholders})`,
      sourceTicketIds
    );
    if (sourceTickets.length !== sourceTicketIds.length) {
      return res.status(404).json({ error: 'One or more source tickets not found' });
    }
    
    const { rows: targetTicket } = await safeQuery(
      `SELECT id, ticket_number FROM support_tickets WHERE id = $1`,
      [targetTicketId]
    );
    if (!targetTicket[0]) {
      return res.status(404).json({ error: 'Target ticket not found' });
    }
    
    // Move replies from source to target
    await safeQuery(
      `UPDATE support_ticket_replies SET ticket_id = $1 WHERE ticket_id IN (${placeholders})`,
      [targetTicketId, ...sourceTicketIds]
    );
    
    // Move attachments
    await safeQuery(
      `UPDATE support_ticket_attachments SET ticket_id = $1 WHERE ticket_id IN (${placeholders})`,
      [targetTicketId, ...sourceTicketIds]
    );
    
    // Add merge note to target
    const mergeNote = `Merged ${sourceTicketIds.length} ticket(s): ${sourceTickets.map(t => t.ticket_number).join(', ')}. Reason: ${reason || 'Duplicate tickets'}`;
    await safeQuery(
      `INSERT INTO support_ticket_replies (ticket_id, user_id, is_admin, message, metadata)
       VALUES ($1, $2, true, $3, $4)`,
      [targetTicketId, req.user.id, mergeNote, JSON.stringify({ type: 'merge', sourceTickets: sourceTicketIds, reason })]
    );
    
    // Close source tickets
    await safeQuery(
      `UPDATE support_tickets SET status = 'closed', admin_notes = COALESCE(admin_notes, '') || '\n[MERGED INTO ' || $1 || '] ' || $2 WHERE id IN (${placeholders})`,
      [targetTicket[0].ticket_number, mergeNote, ...sourceTicketIds]
    );
    
    // Notify users
    for (const st of sourceTickets) {
      emitToUser(st.user_id, 'ticket:merged', {
        sourceTicketId: st.id,
        targetTicketId,
        targetTicketNumber: targetTicket[0].ticket_number
      });
    }
    
    return res.json({ success: true, merged: sourceTickets.length, targetTicket: targetTicket[0] });
  } catch (err) {
    console.error('[support/tickets/merge] Error:', err.message);
    return res.status(500).json({ error: 'Failed to merge tickets' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// INTERNAL NOTES — Admin-only notes on tickets
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/tickets/:id/internal-notes', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { note } = req.body;
    if (!note || !note.trim()) {
      return res.status(400).json({ error: 'Note content required' });
    }
    
    const { rows } = await safeQuery(
      `INSERT INTO support_ticket_replies (ticket_id, user_id, is_admin, message, metadata)
       VALUES ($1, $2, true, $3, $4)
       RETURNING *`,
      [id, req.user.id, note.trim(), JSON.stringify({ type: 'internal_note' })]
    );
    
    // Emit real-time update
    emitToOrg('support', 'ticket:internal_note', {
      ticketDbId: id,
      note: rows[0]
    });
    
    return res.status(201).json({ note: rows[0] });
  } catch (err) {
    console.error('[support/tickets/:id/internal-notes] Error:', err.message);
    return res.status(500).json({ error: 'Failed to add internal note' });
  }
});

router.get('/tickets/:id/internal-notes', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await safeQuery(
      `SELECT r.*, u.full_name as author_name
       FROM support_ticket_replies r
       JOIN users u ON r.user_id = u.id
       WHERE r.ticket_id = $1 AND r.metadata->>'type' = 'internal_note'
       ORDER BY r.created_at DESC`,
      [id]
    );
    return res.json({ notes: rows });
  } catch (err) {
    console.error('[support/tickets/:id/internal-notes GET] Error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch internal notes' });
  }
});

  // ════════════════════════════════════════════════════════════════════════════
  // SENTIMENT ANALYSIS — Ticket sentiment & urgency
  // ════════════════════════════════════════════════════════════════════════════
  
  // POST /api/support/sentiment — analyze sentiment of text
  router.post('/sentiment', optionalAuth, async (req, res) => {
    try {
      const { text } = req.body;
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ error: 'Text is required' });
      }
      const result = analyzeSentiment(text);
      return res.json({ sentiment: result });
    } catch (err) {
      console.error('[support/sentiment] Error:', err.message);
      return res.status(500).json({ error: 'Failed to analyze sentiment' });
    }
  });
  
  // GET /api/support/tickets/:id/sentiment — get ticket sentiment with trend
  router.get('/tickets/:id/sentiment', authenticate, async (req, res) => {
    try {
      const { id } = req.params;
      const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
      
      const ticketResult = await safeQuery(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (!ticketResult.rows[0]) {
        return res.status(404).json({ error: 'Ticket not found' });
      }
      
      const ticket = ticketResult.rows[0];
      if (!isAdmin && ticket.user_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }
      
      // Get replies for trend analysis
      const repliesResult = await safeQuery(
        `SELECT message, created_at FROM support_ticket_replies WHERE ticket_id = $1 ORDER BY created_at ASC`,
        [id]
      );
      
      const sentiment = analyzeTicketSentiment(ticket);
      const trend = getSentimentTrend(repliesResult.rows);
      
      // Also analyze each reply for timeline
      const replySentiments = repliesResult.rows.map(r => ({
        id: r.id,
        created_at: r.created_at,
        ...analyzeSentiment(r.message)
      }));
      
      return res.json({
        ticketId: ticket.ticket_number,
        sentiment: sentiment.sentiment,
        urgency: sentiment.urgency,
        score: sentiment.score,
        comparative: sentiment.comparative,
        trend,
        positiveKeywords: sentiment.positive,
        negativeKeywords: sentiment.negative,
        replyTimeline: replySentiments
      });
    } catch (err) {
      console.error('[support/tickets/:id/sentiment] Error:', err.message);
      return res.status(500).json({ error: 'Failed to analyze sentiment' });
    }
  });
  
  // GET /api/support/sentiment/stats — aggregate sentiment stats (admin)
  router.get('/sentiment/stats', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
    try {
      const { days = 30 } = req.query;
      
      const ticketsResult = await safeQuery(`
        SELECT id, subject, message, created_at, status, priority
        FROM support_tickets
        WHERE created_at > NOW() - INTERVAL '${parseInt(days)} days'
        ORDER BY created_at DESC
      `);
      
      const sentiments = ticketsResult.rows.map(t => analyzeTicketSentiment(t));
      
      const stats = {
        total: sentiments.length,
        positive: sentiments.filter(s => s.sentiment === 'positive').length,
        negative: sentiments.filter(s => s.sentiment === 'negative').length,
        neutral: sentiments.filter(s => s.sentiment === 'neutral').length,
        urgent: sentiments.filter(s => s.urgency === 'high').length,
        avgScore: sentiments.reduce((sum, s) => sum + s.score, 0) / (sentiments.length || 1),
        byStatus: {},
        byPriority: {},
        trend: sentiments.length > 10 ? 
          (sentiments.slice(-10).reduce((sum, s) => sum + s.score, 0) / 10 > 
           sentiments.slice(0, 10).reduce((sum, s) => sum + s.score, 0) / 10 ? 'improving' : 'declining') 
          : 'stable'
      };
      
      sentiments.forEach(s => {
        // Get original ticket for status/priority
        const ticket = ticketsResult.rows.find(t => analyzeTicketSentiment(t).score === s.score);
        if (ticket) {
          stats.byStatus[ticket.status] = (stats.byStatus[ticket.status] || 0) + 1;
          stats.byPriority[ticket.priority] = (stats.byPriority[ticket.priority] || 0) + 1;
        }
      });
      
      return res.json({ stats, periodDays: parseInt(days) });
    } catch (err) {
      console.error('[support/sentiment/stats] Error:', err.message);
      return res.status(500).json({ error: 'Failed to get sentiment stats' });
    }
  });
  
  // ─────────────────────────────────────────────────────────────────────────────
  // Email helpers
  // ─────────────────────────────────────────────────────────────────────────────
  async function sendTicketNotificationEmail(ticket) {
  const supportEmail = process.env.ADMIN_EMAIL || process.env.SUPPORT_TEAM_EMAIL || 'support@ethertrack.in';

  await sendNewTicketInternalAlert(supportEmail, {
    ticketNumber: ticket.ticket_number,
    userEmail: ticket.email,
    userName: ticket.name,
    subjectLine: ticket.subject || '(no subject)',
    page: ticket.page || 'unknown',
    message: ticket.message,
  });
}

async function sendUserConfirmationEmail(ticket) {
  await sendSupportTicketReceivedEmail(ticket.email, {
    name: ticket.name,
    ticketNumber: ticket.ticket_number,
  });
}

module.exports = router;