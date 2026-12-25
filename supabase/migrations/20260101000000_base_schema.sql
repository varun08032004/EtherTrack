-- Base schema for EtherTrack
-- This migration creates all core tables before financial migrations

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ENUMS
CREATE TYPE user_role        AS ENUM ('user', 'developer', 'verifier', 'admin');
CREATE TYPE kyc_status       AS ENUM ('pending', 'submitted', 'verified', 'rejected');
CREATE TYPE project_status   AS ENUM ('pending', 'under_review', 'approved', 'rejected', 'suspended');
CREATE TYPE project_type     AS ENUM ('Forestry', 'Renewable', 'Methane', 'Efficiency', 'Ocean', 'Agriculture');
CREATE TYPE credit_standard  AS ENUM ('VCS', 'GS', 'CDM', 'ACR', 'BEE');
CREATE TYPE batch_status     AS ENUM ('pending', 'approved', 'tokenised', 'exhausted', 'expired');
CREATE TYPE tx_type          AS ENUM ('MINT', 'LIST', 'DELIST', 'TRADE', 'RETIRE', 'TRANSFER', 'BID', 'BID_CANCEL');
CREATE TYPE retirement_reason AS ENUM ('voluntary', 'compliance', 'offset', 'other');

-- USERS
CREATE TABLE users (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email             VARCHAR(255) UNIQUE NOT NULL,
  password_hash     VARCHAR(255) NOT NULL,
  full_name         VARCHAR(255),
  company_name      VARCHAR(255),
  role              user_role DEFAULT 'user',
  wallet_address    VARCHAR(42) UNIQUE,
  wallet_bound_at   TIMESTAMP,
  kyc_status        kyc_status DEFAULT 'pending',
  kyc_data_hash     VARCHAR(66),
  kyc_verified_at   TIMESTAMP,
  kyc_verified_by   UUID REFERENCES users(id),
  kyc_aadhaar_hash  VARCHAR(66),
  kyc_pan_hash      VARCHAR(66),
  kyc_tier          VARCHAR(20) DEFAULT 'none',
  kyc_type          VARCHAR(20) DEFAULT 'individual',
  kyc_submission_id UUID,
  kyc_submitted_at  TIMESTAMP,
  email_verified    BOOLEAN DEFAULT FALSE,
  email_otp         VARCHAR(6),
  email_otp_expires TIMESTAMP,
  otp_attempts      INTEGER DEFAULT 0,
  provider          VARCHAR(20) DEFAULT 'email',
  firebase_uid      VARCHAR(128),
  is_active         BOOLEAN DEFAULT TRUE,
  last_login        TIMESTAMP,
  phone             VARCHAR(30),
  bio               VARCHAR(280),
  timezone          VARCHAR(50),
  avatar_url        VARCHAR(500),
  notification_prefs JSONB,
  company_gstin     VARCHAR(20),
  company_pan       VARCHAR(20),
  company_cin       VARCHAR(30),
  industry_sector   VARCHAR(100),
  company_type      VARCHAR(50),
  is_company_account BOOLEAN DEFAULT FALSE,
  designation       VARCHAR(100),
  org_id            UUID,
  team_role         VARCHAR(50),
  subscription_plan VARCHAR(20) DEFAULT 'free',
  plan_selected     BOOLEAN DEFAULT FALSE,
  subscription_renewal_date TIMESTAMP,
  subscription_cycle VARCHAR(20) DEFAULT 'monthly',
  subscription_activated_at TIMESTAMP,
  inr_balance       NUMERIC(20, 2) DEFAULT 0,
  inr_balance_locked NUMERIC(20, 2) DEFAULT 0,
  inr_balance_paise BIGINT DEFAULT 0,
  two_fa_enabled    BOOLEAN DEFAULT FALSE,
  created_at        TIMESTAMP DEFAULT NOW(),
  updated_at        TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_wallet ON users(wallet_address);
CREATE INDEX idx_users_firebase_uid ON users(firebase_uid);
CREATE INDEX idx_users_org_id ON users(org_id);

-- REFRESH TOKENS
CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token       TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMP NOT NULL,
  revoked     BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMP DEFAULT NOW()
);

-- USER SESSIONS
CREATE TABLE user_sessions (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  browser      VARCHAR(200),
  os           VARCHAR(100),
  device_type  VARCHAR(50),
  ip_address   VARCHAR(45),
  is_current   BOOLEAN DEFAULT FALSE,
  last_active_at TIMESTAMP DEFAULT NOW(),
  created_at   TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_user_sessions_user ON user_sessions(user_id);

-- PROFILE ACTIVITY LOG
CREATE TABLE profile_activity_log (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action      VARCHAR(100) NOT NULL,
  meta        JSONB,
  ip_hint     VARCHAR(45),
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_profile_activity_user ON profile_activity_log(user_id);

-- ORGANISATIONS
CREATE TABLE organisations (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                  VARCHAR(255) NOT NULL,
  slug                  VARCHAR(100) UNIQUE NOT NULL,
  company_type          VARCHAR(50),
  industry              VARCHAR(100),
  owner_id              UUID NOT NULL REFERENCES users(id),
  subscription_plan     VARCHAR(20) DEFAULT 'starter',
  subscription_status   VARCHAR(20) DEFAULT 'trial',
  seats_limit           INTEGER DEFAULT 3,
  created_at            TIMESTAMP DEFAULT NOW(),
  updated_at            TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_organisations_owner ON organisations(owner_id);

-- ORG MEMBERS
CREATE TABLE org_members (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id       UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_role    VARCHAR(50) NOT NULL,
  status       VARCHAR(20) DEFAULT 'pending',
  invited_at   TIMESTAMP DEFAULT NOW(),
  accepted_at  TIMESTAMP,
  created_at   TIMESTAMP DEFAULT NOW(),
  UNIQUE(org_id, user_id)
);

CREATE INDEX idx_org_members_user ON org_members(user_id);

-- PROJECTS
CREATE TABLE projects (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  developer_id      UUID NOT NULL REFERENCES users(id),
  name              VARCHAR(500) NOT NULL,
  project_code      VARCHAR(50) UNIQUE,
  standard          credit_standard NOT NULL,
  project_type      project_type NOT NULL,
  location          VARCHAR(500),
  country           VARCHAR(100),
  coordinates       JSONB,
  description       TEXT,
  methodology       VARCHAR(255),
  developer_name    VARCHAR(255),
  verifier_name     VARCHAR(255),
  total_credits     BIGINT DEFAULT 0,
  issued_credits    BIGINT DEFAULT 0,
  retired_credits   BIGINT DEFAULT 0,
  ipfs_document_hash VARCHAR(100),
  ipfs_image_hash    VARCHAR(100),
  status            project_status DEFAULT 'pending',
  approved_by       UUID REFERENCES users(id),
  approved_at       TIMESTAMP,
  rejection_reason  TEXT,
  created_at        TIMESTAMP DEFAULT NOW(),
  updated_at        TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_projects_developer ON projects(developer_id);
CREATE INDEX idx_projects_status ON projects(status);

-- CARBON BATCHES
CREATE TABLE carbon_batches (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id          UUID NOT NULL REFERENCES projects(id),
  developer_id        UUID NOT NULL REFERENCES users(id),
  batch_number        VARCHAR(100) UNIQUE NOT NULL,
  serial_number_from  VARCHAR(100),
  serial_number_to    VARCHAR(100),
  vintage_year        INTEGER NOT NULL,
  total_credits       INTEGER NOT NULL,
  available_credits   INTEGER NOT NULL,
  retired_credits     INTEGER DEFAULT 0,
  listed_quantity     INTEGER DEFAULT 0,
  token_id            INTEGER UNIQUE,
  tx_hash_mint        VARCHAR(66),
  tokenised_at        TIMESTAMP,
  tokenised_by        UUID REFERENCES users(id),
  ipfs_metadata_hash  VARCHAR(100),
  metadata_uri        VARCHAR(500),
  status              batch_status DEFAULT 'pending',
  expires_at          TIMESTAMP,
  custody_model       VARCHAR(20) DEFAULT 'pooled',
  created_at          TIMESTAMP DEFAULT NOW(),
  updated_at          TIMESTAMP DEFAULT NOW(),
  CONSTRAINT chk_available_credits_nonneg CHECK (available_credits >= 0),
  CONSTRAINT chk_retired_credits_nonneg CHECK (retired_credits >= 0),
  CONSTRAINT chk_total_credits_positive CHECK (total_credits > 0),
  CONSTRAINT chk_available_gte_listed CHECK (available_credits >= COALESCE(listed_quantity, 0))
);

CREATE INDEX idx_batches_project ON carbon_batches(project_id);
CREATE INDEX idx_batches_token_id ON carbon_batches(token_id);
CREATE INDEX idx_batches_status ON carbon_batches(status);
CREATE INDEX idx_batches_developer ON carbon_batches(developer_id);

-- KYC SUBMISSIONS
CREATE TABLE kyc_submissions (
  id                          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id                     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name                   VARCHAR(255) NOT NULL,
  id_type                     VARCHAR(20) NOT NULL,
  phone                       VARCHAR(30),
  kyc_data_hash               VARCHAR(66) NOT NULL,
  aadhaar_hash                VARCHAR(66),
  pan_hash                    VARCHAR(66),
  doc_ipfs_hash               VARCHAR(100) NOT NULL,
  status                      VARCHAR(20) DEFAULT 'pending',
  kyc_tier                    VARCHAR(20) DEFAULT 'phone',
  idempotency_key             VARCHAR(128),
  consent_given               BOOLEAN DEFAULT FALSE,
  consent_at                  TIMESTAMP,
  kyc_type                    VARCHAR(20) DEFAULT 'individual',
  entity_name                 VARCHAR(255),
  gstin                       VARCHAR(20),
  gstin_hash                  VARCHAR(66),
  business_pan                VARCHAR(20),
  cin                         VARCHAR(30),
  signatory_designation       VARCHAR(100),
  business_doc_ipfs_hash      VARCHAR(100),
  submitted_at                TIMESTAMP DEFAULT NOW(),
  reviewed_at                 TIMESTAMP,
  reviewed_by                 UUID REFERENCES users(id),
  rejection_reason            TEXT,
  deleted_at                  TIMESTAMP
);

CREATE INDEX idx_kyc_user ON kyc_submissions(user_id);
CREATE INDEX idx_kyc_status ON kyc_submissions(status);
CREATE INDEX idx_kyc_idempotency ON kyc_submissions(idempotency_key);

-- KYC EVENTS
CREATE TABLE kyc_events (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  submission_id   UUID NOT NULL REFERENCES kyc_submissions(id) ON DELETE CASCADE,
  actor_id        UUID REFERENCES users(id),
  action          VARCHAR(50) NOT NULL,
  from_status     VARCHAR(20),
  to_status       VARCHAR(20),
  meta            JSONB,
  ip_address      VARCHAR(45),
  user_agent      TEXT,
  created_at      TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_kyc_events_submission ON kyc_events(submission_id);

-- KYC IDEMPOTENCY KEYS
CREATE TABLE kyc_idempotency_keys (
  key         VARCHAR(128) NOT NULL,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  response    JSONB NOT NULL,
  expires_at  TIMESTAMP NOT NULL DEFAULT NOW() + INTERVAL '24 hours',
  created_at  TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (key, user_id)
);

CREATE INDEX idx_kyc_idempotency_expires ON kyc_idempotency_keys(expires_at);

-- LEDGER LISTINGS
CREATE TABLE ledger_listings (
  id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_id                INTEGER NOT NULL,
  batch_id                UUID REFERENCES carbon_batches(id),
  amount                  INTEGER NOT NULL,
  amount_remaining        INTEGER NOT NULL,
  price_per_credit_inr    NUMERIC(20, 2) NOT NULL,
  expires_at              TIMESTAMP,
  active                  BOOLEAN DEFAULT TRUE,
  created_at              TIMESTAMP DEFAULT NOW(),
  updated_at              TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ledger_listings_seller ON ledger_listings(seller_id);
CREATE INDEX idx_ledger_listings_token ON ledger_listings(token_id);
CREATE INDEX idx_ledger_listings_active ON ledger_listings(active);

-- CREDIT LEDGER ENTRIES
CREATE TABLE credit_ledger_entries (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  onchain_log_id        BIGINT,
  user_id               UUID NOT NULL REFERENCES users(id),
  user_id_hash          VARCHAR(66) NOT NULL,
  token_id              INTEGER NOT NULL,
  amount_delta          INTEGER NOT NULL,
  action_type           VARCHAR(20) NOT NULL,
  ref_hash              VARCHAR(66) NOT NULL,
  ref_table             VARCHAR(50),
  ref_id                UUID,
  note                  TEXT,
  tx_hash               VARCHAR(66),
  block_number          BIGINT,
  chain_status          VARCHAR(20) DEFAULT 'confirmed',
  created_at            TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_credit_ledger_user ON credit_ledger_entries(user_id);
CREATE INDEX idx_credit_ledger_token ON credit_ledger_entries(token_id);
CREATE INDEX idx_credit_ledger_ref ON credit_ledger_entries(ref_table, ref_id);
CREATE INDEX idx_credit_ledger_tx_hash ON credit_ledger_entries(tx_hash);

-- CREDIT LEDGER BALANCES
CREATE TABLE credit_ledger_balances (
  user_id               UUID NOT NULL REFERENCES users(id),
  token_id              INTEGER NOT NULL,
  balance               INTEGER NOT NULL DEFAULT 0,
  total_retired         INTEGER NOT NULL DEFAULT 0,
  updated_at            TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (user_id, token_id),
  CONSTRAINT chk_ledger_balance_nonneg CHECK (balance >= 0),
  CONSTRAINT chk_ledger_retired_nonneg CHECK (total_retired >= 0)
);

-- PENDING CHAIN LOGS
CREATE TABLE pending_chain_logs (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trade_id              UUID NOT NULL,
  payload               JSONB NOT NULL,
  attempts              INTEGER NOT NULL DEFAULT 0,
  next_retry_at         TIMESTAMP NOT NULL DEFAULT NOW(),
  created_at            TIMESTAMP DEFAULT NOW(),
  UNIQUE (trade_id)
);

CREATE INDEX idx_pending_chain_logs_retry ON pending_chain_logs(next_retry_at) WHERE attempts < 5;

-- AUDIT LOG
CREATE TABLE audit_log (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID REFERENCES users(id),
  action      VARCHAR(100) NOT NULL,
  entity      VARCHAR(100),
  entity_id   VARCHAR(100),
  old_value   JSONB,
  new_value   JSONB,
  ip_address  VARCHAR(45),
  user_agent  TEXT,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_user ON audit_log(user_id);
CREATE INDEX idx_audit_action ON audit_log(action);

-- ADMIN AUDIT LOG
CREATE TABLE admin_audit_log (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_id      UUID NOT NULL REFERENCES users(id),
  action        VARCHAR(100) NOT NULL,
  target_user_id UUID,
  details       TEXT,
  created_at    TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_admin_audit_admin ON admin_audit_log(admin_id);

-- NOTIFICATIONS
CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        VARCHAR(50) NOT NULL,
  title       VARCHAR(255) NOT NULL,
  message     TEXT NOT NULL,
  link        VARCHAR(500),
  meta        JSONB,
  read        BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(read);

-- EMAIL QUEUE
CREATE TABLE email_queue (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  to_email    VARCHAR(255) NOT NULL,
  subject     VARCHAR(500) NOT NULL,
  template    VARCHAR(100) NOT NULL,
  data        JSONB NOT NULL,
  priority    INTEGER DEFAULT 0,
  attempts    INTEGER DEFAULT 0,
  status      VARCHAR(20) DEFAULT 'pending',
  error       TEXT,
  scheduled_at TIMESTAMP DEFAULT NOW(),
  sent_at     TIMESTAMP,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_email_queue_status ON email_queue(status);
CREATE INDEX idx_email_queue_scheduled ON email_queue(scheduled_at);

-- USED CHALLENGE HASHES
CREATE TABLE used_challenge_hashes (
  hash      VARCHAR(64) PRIMARY KEY,
  used_at   TIMESTAMP DEFAULT NOW()
);

-- ETH INR RATES
CREATE TABLE eth_inr_rates (
  id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  rate      NUMERIC(20, 2) NOT NULL,
  source    VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_eth_inr_rates_created ON eth_inr_rates(created_at);

-- AUTO UPDATE TIMESTAMPS
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_projects_updated_at BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_batches_updated_at BEFORE UPDATE ON carbon_batches FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_organisations_updated_at BEFORE UPDATE ON organisations FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_org_members_updated_at BEFORE UPDATE ON org_members FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_ledger_listings_updated_at BEFORE UPDATE ON ledger_listings FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_kyc_submissions_updated_at BEFORE UPDATE ON kyc_submissions FOR EACH ROW EXECUTE FUNCTION update_updated_at();