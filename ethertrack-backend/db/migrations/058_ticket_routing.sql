-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 058: Support Ticket Routing Rules
-- ═══════════════════════════════════════════════════════════════════════════════
-- Smart routing rules engine for automatic ticket assignment
-- ─────────────────────────────────────────────────────────────────────────────

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'support_tickets') THEN
        
        CREATE TABLE IF NOT EXISTS support_routing_rules (
          id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name            VARCHAR(200) NOT NULL,
          description     TEXT,
          priority        INTEGER DEFAULT 100,  -- Lower = higher priority
          is_active       BOOLEAN DEFAULT TRUE,
          
          -- Conditions (JSON)
          conditions      JSONB DEFAULT '{}',
          /* Example conditions:
          {
            "priority": ["critical", "urgent"],
            "page": ["/kyc", "/wallet"],
            "keywords": ["refund", "chargeback", "fraud"],
            "userTier": ["enterprise", "corporate"],
            "businessHoursOnly": true,
            "sentiment": "negative",
            "urgency": "high",
            "customJs": "context.messageLength > 500 && context.sentiment === 'negative'"
          }
          */
          
          -- Actions
          assignee_type   VARCHAR(20) DEFAULT 'user',  -- 'user', 'group', 'round_robin'
          assignee_id     UUID REFERENCES users(id),   -- Specific user or group ID
          set_priority    VARCHAR(20),                 -- 'critical', 'urgent', 'high', 'normal', 'low'
          add_tags        TEXT[],                      -- Tags to add to ticket
          sla_override_hours INTEGER,                  -- Override SLA hours
          auto_reply_template_id UUID,                 -- Template ID for auto-reply
          
          -- Metadata
          created_by      UUID REFERENCES users(id),
          created_at      TIMESTAMP DEFAULT NOW(),
          updated_at      TIMESTAMP DEFAULT NOW()
        );
    
        CREATE INDEX IF NOT EXISTS idx_routing_rules_active ON support_routing_rules(is_active, priority);
    
        -- Routing groups for round-robin assignment
        CREATE TABLE IF NOT EXISTS support_routing_groups (
          id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name            VARCHAR(200) NOT NULL,
          description     TEXT,
          is_active       BOOLEAN DEFAULT TRUE,
          created_at      TIMESTAMP DEFAULT NOW(),
          updated_at      TIMESTAMP DEFAULT NOW()
        );
    
        -- Group members
        CREATE TABLE IF NOT EXISTS support_routing_group_members (
          id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          group_id        UUID NOT NULL REFERENCES support_routing_groups(id) ON DELETE CASCADE,
          user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          weight          INTEGER DEFAULT 1,  -- For weighted round-robin
          is_active       BOOLEAN DEFAULT TRUE,
          created_at      TIMESTAMP DEFAULT NOW(),
          UNIQUE(group_id, user_id)
        );
    
        -- Routing history for audit
        CREATE TABLE IF NOT EXISTS support_routing_history (
          id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          ticket_id       UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
          rule_id         UUID REFERENCES support_routing_rules(id) ON DELETE SET NULL,
          rule_name       VARCHAR(200),
          assignee_type   VARCHAR(20),
          assignee_id     UUID,
          previous_assignee_id UUID,
          matched_conditions JSONB,
          created_at      TIMESTAMP DEFAULT NOW()
        );
    
        CREATE INDEX IF NOT EXISTS idx_routing_history_ticket ON support_routing_history(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_routing_history_rule ON support_routing_history(rule_id);
    
        -- Insert default routing rules
        INSERT INTO support_routing_rules (name, description, priority, conditions, assignee_type, set_priority, add_tags, created_by) VALUES
        ('Critical Priority - Immediate Escalation', 'Route critical priority tickets to senior support', 10,
         '{"priority": ["critical"]}', 'round_robin', 'critical', ARRAY['escalated', 'critical'], NULL),
         
        ('Urgent Billing Issues', 'Route urgent billing/refund tickets to billing team', 20,
         '{"priority": ["urgent"], "keywords": ["refund", "chargeback", "billing", "payment failed", "charge"]}', 'group', 'urgent', ARRAY['billing', 'urgent'], NULL),
         
        ('KYC Verification Issues', 'Route KYC-related tickets to compliance team', 30,
         '{"page": ["/kyc"], "keywords": ["kyc", "verification", "document", "rejected", "aadhaar", "pan"]}', 'group', 'high', ARRAY['kyc', 'compliance'], NULL),
         
        ('Wallet/Transaction Issues', 'Route wallet and blockchain issues to technical team', 40,
         '{"page": ["/wallet", "/transaction"], "keywords": ["wallet", "metamask", "transaction failed", "gas", "nonce", "blockchain"]}', 'group', 'high', ARRAY['wallet', 'technical'], NULL),
         
        ('Negative Sentiment Escalation', 'Auto-escalate tickets with negative sentiment', 50,
         '{"sentiment": "negative", "urgency": "high"}', 'round_robin', 'urgent', ARRAY['escalated', 'sentiment'], NULL),
         
        ('Enterprise Customer Priority', 'Enterprise tier customers get priority routing', 60,
         '{"userTier": ["enterprise", "corporate"]}', 'round_robin', 'high', ARRAY['enterprise', 'priority'], NULL),
         
        ('After-Hours Critical', 'Critical tickets outside business hours get immediate attention', 70,
         '{"priority": ["critical", "urgent"], "businessHoursOnly": false, "customJs": "context.hourOfDay < 9 || context.hourOfDay >= 18 || context.dayOfWeek === 0 || context.dayOfWeek === 6"}', 'round_robin', 'critical', ARRAY['after-hours', 'critical'], NULL),
         
        ('Long-Waiting Tickets', 'Tickets open > 24h without response get escalated', 80,
         '{"customJs": "context.timeSinceCreated > 24 * 60 * 60 * 1000 && !context.firstResponseAt"}', 'round_robin', 'urgent', ARRAY['escalated', 'stalled'], NULL)
        ON CONFLICT DO NOTHING;
    
        -- Create default routing groups
        INSERT INTO support_routing_groups (name, description) VALUES
        ('Senior Support', 'Senior support agents for escalated tickets'),
        ('Billing Team', 'Billing and refund specialists'),
        ('Compliance Team', 'KYC and compliance specialists'),
        ('Technical Team', 'Wallet, blockchain, and technical issues'),
        ('Senior Engineers', 'Senior engineering team for critical issues')
        ON CONFLICT DO NOTHING;
        
        -- Add group members (would be populated by admin)
        -- INSERT INTO support_routing_group_members (group_id, user_id, weight) VALUES
        -- ((SELECT id FROM support_routing_groups WHERE name = 'Senior Support'), '<admin-user-id>', 1),
        -- ((SELECT id FROM support_routing_groups WHERE name = 'Billing Team'), '<billing-user-id>', 1);
        
    END IF;
END $$;