-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 055: Support Ticket Threading & Attachments
-- Adds replies, attachments, SLA tracking, and chat context to support tickets
-- ─────────────────────────────────────────────────────────────────────────────

-- Only proceed if support_tickets table exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'support_tickets') THEN
        
        -- Ticket replies/conversation threading
        CREATE TABLE IF NOT EXISTS support_ticket_replies (
          id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          ticket_id       UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
          user_id         UUID REFERENCES users(id) ON DELETE SET NULL,  -- null = admin reply
          is_admin        BOOLEAN DEFAULT FALSE,
          message         TEXT NOT NULL,
          metadata        JSONB DEFAULT '{}',  -- { chatContext, attachments, etc }
          created_at      TIMESTAMP DEFAULT NOW(),
          updated_at      TIMESTAMP DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_ticket_replies_ticket ON support_ticket_replies(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_ticket_replies_user ON support_ticket_replies(user_id);

        -- Ticket attachments
        CREATE TABLE IF NOT EXISTS support_ticket_attachments (
          id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          ticket_id       UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
          reply_id        UUID REFERENCES support_ticket_replies(id) ON DELETE CASCADE,
          file_name       VARCHAR(255) NOT NULL,
          file_size       BIGINT NOT NULL,
          mime_type       VARCHAR(100) NOT NULL,
          ipfs_hash       VARCHAR(100),
          storage_url     VARCHAR(500),
          uploaded_by     UUID REFERENCES users(id) ON DELETE SET NULL,
          created_at      TIMESTAMP DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket ON support_ticket_attachments(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_ticket_attachments_reply ON support_ticket_attachments(reply_id);

        -- Add SLA and priority fields to support_tickets
        ALTER TABLE support_tickets
          ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT 'normal',
          ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMP,
          ADD COLUMN IF NOT EXISTS first_response_at TIMESTAMP,
          ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP,
          ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
          ADD COLUMN IF NOT EXISTS chat_context JSONB DEFAULT '{}',
          ADD COLUMN IF NOT EXISTS tags TEXT[],
          ADD COLUMN IF NOT EXISTS satisfaction_rating INTEGER,  -- 1-5
          ADD COLUMN IF NOT EXISTS satisfaction_feedback TEXT;

        -- Priority enum check
        ALTER TABLE support_tickets
          ADD CONSTRAINT chk_priority_valid CHECK (priority IN ('low', 'normal', 'high', 'urgent', 'critical'));

        -- SLA configuration table
        CREATE TABLE IF NOT EXISTS support_sla_config (
          id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          priority        VARCHAR(20) UNIQUE NOT NULL,
          first_response_hours  INTEGER NOT NULL,
          resolution_hours      INTEGER NOT NULL,
          escalation_hours      INTEGER,
          created_at      TIMESTAMP DEFAULT NOW(),
          updated_at      TIMESTAMP DEFAULT NOW()
        );

        INSERT INTO support_sla_config (priority, first_response_hours, resolution_hours, escalation_hours) VALUES
          ('critical', 1, 4, 2),
          ('urgent', 2, 8, 4),
          ('high', 4, 24, 12),
          ('normal', 8, 48, 24),
          ('low', 24, 120, 72)
        ON CONFLICT (priority) DO NOTHING;

        -- Trigger for updated_at (assuming update_updated_at function exists)
        DROP TRIGGER IF EXISTS trg_ticket_replies_updated_at ON support_ticket_replies;
        CREATE TRIGGER trg_ticket_replies_updated_at
          BEFORE UPDATE ON support_ticket_replies
          FOR EACH ROW EXECUTE FUNCTION update_updated_at();

        DROP TRIGGER IF EXISTS trg_sla_config_updated_at ON support_sla_config;
        CREATE TRIGGER trg_sla_config_updated_at
          BEFORE UPDATE ON support_sla_config
          FOR EACH ROW EXECUTE FUNCTION update_updated_at();

        -- View for ticket with latest reply and SLA status
        CREATE OR REPLACE VIEW support_tickets_with_sla AS
        SELECT 
          t.*,
          r.message as latest_reply,
          r.created_at as latest_reply_at,
          r.is_admin as latest_reply_is_admin,
          CASE 
            WHEN t.status IN ('resolved', 'closed') THEN 'met'
            WHEN t.sla_due_at IS NULL THEN 'no_sla'
            WHEN t.sla_due_at < NOW() THEN 'breached'
            WHEN t.sla_due_at < NOW() + INTERVAL '2 hours' THEN 'at_risk'
            ELSE 'on_track'
          END as sla_status,
          EXTRACT(EPOCH FROM (t.sla_due_at - NOW()))/3600 as sla_hours_remaining
        FROM support_tickets t
        LEFT JOIN LATERAL (
          SELECT message, created_at, is_admin
          FROM support_ticket_replies
          WHERE ticket_id = t.id
          ORDER BY created_at DESC
          LIMIT 1
        ) r ON true;
        
    END IF;
END $$;