-- Migration 046: AI Model Gateway tables
-- AI Provider configuration and model registry

CREATE TABLE IF NOT EXISTS ai_model_providers (
    provider_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_type VARCHAR(50) NOT NULL, -- 'nvidia', 'openai', 'azure_openai', 'self_hosted', 'custom'
    name VARCHAR(100) NOT NULL,
    base_url TEXT NOT NULL,
    api_key_encrypted TEXT NOT NULL, -- Encrypted with ERP_CREDS_KEY
    default_model VARCHAR(100) NOT NULL,
    model_type VARCHAR(50) NOT NULL DEFAULT 'chat',
    timeout_ms INTEGER NOT NULL DEFAULT 30000,
    max_tokens INTEGER NOT NULL DEFAULT 4096,
    temperature NUMERIC(3,2) NOT NULL DEFAULT 0.10,
    top_p NUMERIC(3,2),
    frequency_penalty NUMERIC(3,2),
    presence_penalty NUMERIC(3,2),
    custom_headers JSONB,
    is_active BOOLEAN NOT NULL DEFAULT true,
    priority INTEGER NOT NULL DEFAULT 0,
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_ai_model_providers_active ON ai_model_providers(is_active) WHERE is_active = true;
CREATE INDEX idx_ai_model_providers_default ON ai_model_providers(is_default) WHERE is_default = true;

-- AI Model Invocations - tracks every AI call
CREATE TABLE IF NOT EXISTS ai_model_invocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(org_id),
    user_id UUID NOT NULL REFERENCES users(id),
    request_id UUID NOT NULL,
    provider VARCHAR(50) NOT NULL,
    model VARCHAR(100) NOT NULL,
    model_version VARCHAR(50),
    prompt_version VARCHAR(50),
    schema_version VARCHAR(50),
    routing_decision VARCHAR(50), -- 'deterministic', 'ml', 'llm', 'hybrid', 'human_review'
    input_hash VARCHAR(64) NOT NULL,
    output_hash VARCHAR(64),
    timestamp TIMESTAMPTZ NOT NULL,
    latency_ms INTEGER NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    temperature NUMERIC(3,2),
    status VARCHAR(20) NOT NULL, -- 'success', 'error', 'fallback'
    error_code VARCHAR(50),
    fallback_used BOOLEAN NOT NULL DEFAULT false,
    fallback_from VARCHAR(50),
    estimated_cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_model_invocations_org ON ai_model_invocations(organization_id, timestamp DESC);
CREATE INDEX idx_ai_model_invocations_user ON ai_model_invocations(user_id, timestamp DESC);
CREATE INDEX idx_ai_model_invocations_request ON ai_model_invocations(request_id);
CREATE INDEX idx_ai_model_invocations_provider ON ai_model_invocations(provider, timestamp DESC);
CREATE INDEX idx_ai_model_invocations_routing ON ai_model_invocations(routing_decision, timestamp DESC);

-- AI Prompt Versions
CREATE TABLE IF NOT EXISTS ai_prompt_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    version VARCHAR(50) NOT NULL,
    system_prompt TEXT NOT NULL,
    user_prompt_template TEXT NOT NULL,
    schema_version VARCHAR(50) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    is_active BOOLEAN NOT NULL DEFAULT true,
    UNIQUE(name, version)
);

CREATE INDEX idx_ai_prompt_versions_active ON ai_prompt_versions(is_active) WHERE is_active = true;

-- AI Telemetry Events
CREATE TABLE IF NOT EXISTS ai_telemetry_events (
    id BIGSERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    event_type VARCHAR(50) NOT NULL, -- 'request', 'response', 'error', 'fallback', 'cost', 'health'
    provider VARCHAR(50) NOT NULL,
    model VARCHAR(100) NOT NULL,
    organization_id UUID REFERENCES organizations(org_id),
    user_id UUID REFERENCES users(id),
    request_id UUID,
    data JSONB NOT NULL
);

CREATE INDEX idx_ai_telemetry_events_timestamp ON ai_telemetry_events(timestamp DESC);
CREATE INDEX idx_ai_telemetry_events_provider ON ai_telemetry_events(provider, timestamp DESC);
CREATE INDEX idx_ai_telemetry_events_org ON ai_telemetry_events(organization_id, timestamp DESC);
CREATE INDEX idx_ai_telemetry_events_type ON ai_telemetry_events(event_type, timestamp DESC);

-- AI Cost Tracking Aggregates (daily)
CREATE TABLE IF NOT EXISTS ai_cost_daily (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(org_id),
    date DATE NOT NULL,
    documents_processed INTEGER NOT NULL DEFAULT 0,
    records_processed INTEGER NOT NULL DEFAULT 0,
    deterministic_count INTEGER NOT NULL DEFAULT 0,
    ml_count INTEGER NOT NULL DEFAULT 0,
    llm_count INTEGER NOT NULL DEFAULT 0,
    human_review_count INTEGER NOT NULL DEFAULT 0,
    total_tokens_used BIGINT NOT NULL DEFAULT 0,
    total_input_tokens BIGINT NOT NULL DEFAULT 0,
    total_output_tokens BIGINT NOT NULL DEFAULT 0,
    estimated_ai_cost_usd NUMERIC(12,6) NOT NULL DEFAULT 0,
    average_latency_ms NUMERIC(10,2),
    average_tokens_per_document NUMERIC(10,2),
    average_ai_calls_per_document NUMERIC(10,4),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(organization_id, date)
);

CREATE INDEX idx_ai_cost_daily_org_date ON ai_cost_daily(organization_id, date DESC);