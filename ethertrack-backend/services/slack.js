// services/slack.js
// Slack webhook integration for support notifications

const fetch = require('node-fetch');

class SlackNotifier {
  constructor() {
    this.webhookUrl = process.env.SLACK_WEBHOOK_URL;
    this.enabled = !!this.webhookUrl;
    this.channel = process.env.SLACK_CHANNEL || '#support-alerts';
    this.username = 'EtherTrack Support';
    this.iconEmoji = ':seedling:';
  }

  // Send a message to Slack
  async sendMessage(payload) {
    if (!this.enabled) {
      console.log('[Slack] Not configured, skipping notification');
      return { success: false, reason: 'not_configured' };
    }

    try {
      const message = {
        channel: this.channel,
        username: this.username,
        icon_emoji: this.iconEmoji,
        ...payload
      };

      const response = await fetch(this.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
        timeout: 5000
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Slack API error: ${response.status} - ${text}`);
      }

      return { success: true };
    } catch (err) {
      console.error('[Slack] Failed to send message:', err.message);
      return { success: false, error: err.message };
    }
  }

  // Format ticket for Slack
  formatTicket(ticket, event = 'new') {
    const isUrgent = ticket.priority === 'urgent' || ticket.priority === 'critical';
    const isBreached = ticket.sla_due_at && new Date(ticket.sla_due_at) < new Date();
    
    const color = isUrgent ? '#dc2626' : isBreached ? '#f87171' : '#f59e0b';
    const emoji = event === 'new' ? '🎫' : event === 'reply' ? '💬' : event === 'sla_breach' ? '🚨' : '🔔';
    
    const fields = [
      { title: 'Ticket', value: ticket.ticket_number, short: true },
      { title: 'Priority', value: ticket.priority?.toUpperCase() || 'NORMAL', short: true },
      { title: 'Status', value: ticket.status?.replace('_', ' ').toUpperCase() || 'OPEN', short: true },
      { title: 'From', value: `${ticket.name} (${ticket.email})`, short: false },
      { title: 'Page', value: ticket.page || 'unknown', short: true }
    ];

    if (ticket.sla_due_at) {
      const slaDate = new Date(ticket.sla_due_at);
      const isOverdue = slaDate < new Date();
      fields.push({
        title: 'SLA Due',
        value: `${slaDate.toLocaleString()} ${isOverdue ? '🚨 OVERDUE' : ''}`,
        short: true
      });
    }

    if (ticket.subject) {
      fields.push({ title: 'Subject', value: ticket.subject, short: false });
    }

    return {
      attachments: [{
        color,
        author_name: `${emoji} EtherTrack Support`,
        author_icon: 'https://ethertrack.in/favicon.ico',
        fields,
        text: ticket.message?.substring(0, 500) || 'No message',
        footer: 'EtherTrack Support Bot',
        ts: Math.floor(Date.now() / 1000)
      }]
    };
  }

  // Notify about new ticket
  async notifyNewTicket(ticket) {
    return this.sendMessage(this.formatTicket(ticket, 'new'));
  }

  // Notify about ticket reply
  async notifyTicketReply(ticket, reply, isAdmin) {
    const payload = this.formatTicket(ticket, 'reply');
    payload.attachments[0].fields = [
      { title: 'Ticket', value: ticket.ticket_number, short: true },
      { title: 'Replied by', value: isAdmin ? '👨‍💼 Support Team' : `👤 ${reply.user_name || 'User'}`, short: true },
      { title: 'Message', value: reply.message?.substring(0, 300) || 'No message', short: false }
    ];
    payload.attachments[0].color = '#60a5fa';
    return this.sendMessage(payload);
  }

  // Notify about SLA breach
  async notifySLABreach(ticket) {
    const payload = this.formatTicket(ticket, 'sla_breach');
    payload.attachments[0].fields.unshift({
      title: '⚠️ SLA BREACHED',
      value: `Ticket ${ticket.ticket_number} has breached its SLA`,
      short: false
    });
    return this.sendMessage(payload);
  }

  // Notify about SLA at risk
  async notifySLAAtRisk(ticket, hoursRemaining) {
    const payload = this.formatTicket(ticket, 'sla_risk');
    payload.attachments[0].color = '#f59e0b';
    payload.attachments[0].fields.unshift({
      title: '⏰ SLA AT RISK',
      value: `Ticket ${ticket.ticket_number} has ${hoursRemaining.toFixed(1)} hours until SLA breach`,
      short: false
    });
    return this.sendMessage(payload);
  }

  // Send custom alert
  async sendAlert(title, message, level = 'info') {
    const colors = { info: '#60a5fa', warning: '#f59e0b', error: '#f87171', critical: '#dc2626' };
    const emojis = { info: 'ℹ️', warning: '⚠️', error: '❌', critical: '🚨' };
    
    return this.sendMessage({
      attachments: [{
        color: colors[level] || colors.info,
        author_name: `${emojis[level] || 'ℹ️'} EtherTrack Alert`,
        title,
        text: message,
        footer: 'EtherTrack Support Bot',
        ts: Math.floor(Date.now() / 1000)
      }]
    });
  }
}

module.exports = new SlackNotifier();