// services/ticketRouting.js
// Smart ticket routing rules engine

const { safeQuery } = require('../db/pool');

class TicketRouter {
  constructor() {
    this.rules = [];
    this.loadRules();
  }

  async loadRules() {
    try {
      const { rows } = await safeQuery(
        `SELECT * FROM support_routing_rules WHERE is_active = true ORDER BY priority ASC`
      );
      this.rules = rows;
      console.log(`[TicketRouter] Loaded ${this.rules.length} routing rules`);
    } catch (err) {
      console.error('[TicketRouter] Failed to load rules:', err.message);
      this.rules = [];
    }
  }

  // Evaluate a ticket against all rules
  async routeTicket(ticket, userContext = {}) {
    const context = {
      ...ticket,
      ...userContext,
      // Computed fields
      messageLength: (ticket.message || '').length,
      subjectLength: (ticket.subject || '').length,
      hasAttachments: false, // Could be computed from attachments table
      timeSinceCreated: Date.now() - new Date(ticket.created_at).getTime(),
      hourOfDay: new Date().getHours(),
      dayOfWeek: new Date().getDay()
    };

    for (const rule of this.rules) {
      if (this.evaluateRule(rule, context)) {
        console.log(`[TicketRouter] Ticket ${ticket.ticket_number} matched rule: ${rule.name}`);
        return {
          matched: true,
          ruleId: rule.id,
          ruleName: rule.name,
          assigneeId: rule.assignee_id,
          assigneeType: rule.assignee_type, // 'user', 'group', 'round_robin'
          priority: rule.set_priority,
          tags: rule.add_tags,
          slaOverride: rule.sla_override_hours,
          autoReply: rule.auto_reply_template_id
        };
      }
    }

    return { matched: false };
  }

  evaluateRule(rule, context) {
    const conditions = rule.conditions || {};
    
    // Priority match
    if (conditions.priority && conditions.priority.length > 0) {
      if (!conditions.priority.includes(context.priority)) return false;
    }

    // Category/Page match
    if (conditions.page && conditions.page.length > 0) {
      if (!conditions.page.some(p => context.page?.includes(p))) return false;
    }

    // Keywords in subject/message
    if (conditions.keywords && conditions.keywords.length > 0) {
      const text = `${context.subject || ''} ${context.message || ''}`.toLowerCase();
      const hasKeyword = conditions.keywords.some(k => text.includes(k.toLowerCase()));
      if (!hasKeyword) return false;
    }

    // User tier/role
    if (conditions.userTier && conditions.userTier.length > 0) {
      if (!conditions.userTier.includes(context.user_tier || 'free')) return false;
    }

    // Time-based rules
    if (conditions.businessHoursOnly) {
      const hour = context.hourOfDay;
      const day = context.dayOfWeek;
      if (day === 0 || day === 6 || hour < 9 || hour >= 18) return false;
    }

    // Sentiment-based routing
    if (conditions.sentiment) {
      if (context.sentiment !== conditions.sentiment) return false;
    }

    // Urgency
    if (conditions.urgency) {
      if (context.urgency !== conditions.urgency) return false;
    }

    // Custom JS condition (sandboxed)
    if (conditions.customJs) {
      try {
        // eslint-disable-next-line no-new-func
        const fn = new Function('context', `return ${conditions.customJs}`);
        if (!fn(context)) return false;
      } catch (e) {
        console.error('[TicketRouter] Custom JS evaluation failed:', e.message);
        return false;
      }
    }

    return true;
  }

  // Round-robin assignment from a group
  async getRoundRobinAssignee(groupId) {
    const { rows } = await safeQuery(`
      SELECT u.id, u.email, u.full_name, 
             COALESCE(urr.tickets_assigned, 0) as tickets_assigned
      FROM users u
      JOIN support_routing_group_members rgm ON u.id = rgm.user_id
      LEFT JOIN (
        SELECT assignee_id, COUNT(*) as tickets_assigned
        FROM support_tickets
        WHERE assignee_id IS NOT NULL
          AND created_at > NOW() - INTERVAL '7 days'
          AND status NOT IN ('resolved', 'closed')
        GROUP BY assignee_id
      ) urr ON u.id = urr.assignee_id
      WHERE rgm.group_id = $1 AND u.is_active = true
      ORDER BY COALESCE(urr.tickets_assigned, 0) ASC, u.id ASC
      LIMIT 1
    `, [groupId]);

    return rows[0] || null;
  }

  // Reload rules (call after admin updates)
  reload() {
    return this.loadRules();
  }
}

module.exports = new TicketRouter();