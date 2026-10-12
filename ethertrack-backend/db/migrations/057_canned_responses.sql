-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 057: Canned Responses for Support
-- ═══════════════════════════════════════════════════════════════════════════════
-- Adds support_canned_responses table for admin quick replies
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS support_canned_responses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title           VARCHAR(200) NOT NULL,
  category        VARCHAR(100) DEFAULT 'general',
  content         TEXT NOT NULL,
  variables       JSONB DEFAULT '[]',  -- e.g. [{"name": "ticketNumber", "description": "Ticket ID"}, {"name": "userName", "description": "User's name"}]
  is_active       BOOLEAN DEFAULT TRUE,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_canned_responses_category ON support_canned_responses(category);
CREATE INDEX idx_canned_responses_active ON support_canned_responses(is_active);

-- Trigger for updated_at
CREATE TRIGGER trg_canned_responses_updated_at
  BEFORE UPDATE ON support_canned_responses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Insert default canned responses
INSERT INTO support_canned_responses (title, category, content, variables) VALUES
('Greeting', 'general', 'Hi {{userName}}, thank you for reaching out to EtherTrack Support. How can I help you today?', '[{"name": "userName", "description": "User name"}]'),
('Ticket Received', 'general', 'Hi {{userName}}, we have received your ticket {{ticketNumber}}. Our team will review and get back to you within 24 hours.', '[{"name": "userName", "description": "User name"}, {"name": "ticketNumber", "description": "Ticket ID"}]'),
('Need More Info', 'general', 'Hi {{userName}}, thank you for your patience. To help you better, could you please provide: {{infoNeeded}}?', '[{"name": "userName", "description": "User name"}, {"name": "infoNeeded", "description": "Specific information needed"}]'),
('Issue Resolved', 'resolution', 'Hi {{userName}}, your issue has been resolved. {{resolutionDetails}}. If you have any further questions, please let us know!', '[{"name": "userName", "description": "User name"}, {"name": "resolutionDetails", "description": "What was done to resolve"}]'),
('Ticket Closed', 'closure', 'Hi {{userName}}, we are closing ticket {{ticketNumber}} as the issue appears resolved. If the problem persists, please reply to reopen.', '[{"name": "userName", "description": "User name"}, {"name": "ticketNumber", "description": "Ticket ID"}]'),
('KYC Approved', 'kyc', 'Hi {{userName}}, your KYC has been approved! You now have full access to trading and portfolio features.', '[{"name": "userName", "description": "User name"}]'),
('KYC Rejected', 'kyc', 'Hi {{userName}}, your KYC submission needs resubmission. Reason: {{reason}}. Please update and resubmit.', '[{"name": "userName", "description": "User name"}, {"name": "reason", "description": "Rejection reason"}]'),
('Deposit Confirmed', 'billing', 'Hi {{userName}}, your deposit of {{amount}} has been confirmed and credited to your wallet.', '[{"name": "userName", "description": "User name"}, {"name": "amount", "description": "Deposit amount"}]'),
('Withdrawal Processed', 'billing', 'Hi {{userName}}, your withdrawal of {{amount}} has been processed and sent to your bank account.', '[{"name": "userName", "description": "User name"}, {"name": "amount", "description": "Withdrawal amount"}]'),
('Escalation Notice', 'escalation', 'Hi {{userName}}, your ticket {{ticketNumber}} has been escalated to our senior support team. They will contact you within {{timeframe}}.', '[{"name": "userName", "description": "User name"}, {"name": "ticketNumber", "description": "Ticket ID"}, {"name": "timeframe", "description": "Expected response time"}]')
ON CONFLICT DO NOTHING;