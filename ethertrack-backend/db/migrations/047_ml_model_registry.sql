-- Migration 047: ML Model Registry and Training tables

-- ML Model Registry
CREATE TABLE IF NOT EXISTS ml_model_registry (
    id VARCHAR(200) PRIMARY KEY, -- modelName_modelVersion
    model_name VARCHAR(100) NOT NULL,
    model_version VARCHAR(50) NOT NULL,
    model_type VARCHAR(50) NOT NULL, -- 'activity_classification', 'anomaly_detection', 'unit_normalization'
    status VARCHAR(20) NOT NULL DEFAULT 'ready', -- 'training', 'ready', 'deployed', 'archived', 'failed'
    metadata JSONB NOT NULL,
    artifact_path TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    deployed_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ,
    UNIQUE(model_name, model_version)
);

CREATE INDEX idx_ml_model_registry_type_status ON ml_model_registry(model_type, status);
CREATE INDEX idx_ml_model_registry_deployed ON ml_model_registry(deployed_at) WHERE status = 'deployed';

-- ML Training Dataset
CREATE TABLE IF NOT EXISTS ml_training_dataset (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_version VARCHAR(50) NOT NULL,
    model_type VARCHAR(50) NOT NULL,
    input JSONB NOT NULL,
    label JSONB NOT NULL,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_ml_training_dataset_version ON ml_training_dataset(dataset_version, model_type);

-- ML Training Runs
CREATE TABLE IF NOT EXISTS ml_training_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_name VARCHAR(100) NOT NULL,
    model_version VARCHAR(50) NOT NULL,
    model_type VARCHAR(50) NOT NULL,
    training_dataset_version VARCHAR(50) NOT NULL,
    training_config JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'started', -- 'started', 'completed', 'failed'
    training_metrics JSONB,
    error TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    triggered_by UUID REFERENCES users(id)
);

CREATE INDEX idx_ml_training_runs_model ON ml_training_runs(model_name, model_version);
CREATE INDEX idx_ml_training_runs_status ON ml_training_runs(status);

-- ML Inference Events
CREATE TABLE IF NOT EXISTS ml_inference_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_id VARCHAR(200) NOT NULL REFERENCES ml_model_registry(id),
    model_name VARCHAR(100) NOT NULL,
    model_version VARCHAR(50) NOT NULL,
    organization_id UUID NOT NULL REFERENCES organizations(org_id),
    user_id UUID REFERENCES users(id),
    request_id UUID NOT NULL,
    input_hash VARCHAR(64) NOT NULL,
    output JSONB NOT NULL,
    latency_ms INTEGER NOT NULL,
    confidence NUMERIC(4,3) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL DEFAULT 'success', -- 'success', 'error'
    error_code VARCHAR(50)
);

CREATE INDEX idx_ml_inference_events_model ON ml_inference_events(model_id, timestamp DESC);
CREATE INDEX idx_ml_inference_events_org ON ml_inference_events(organization_id, timestamp DESC);
CREATE INDEX idx_ml_inference_events_user ON ml_inference_events(user_id, timestamp DESC);
CREATE INDEX idx_ml_inference_events_request ON ml_inference_events(request_id);
CREATE INDEX idx_ml_inference_events_status ON ml_inference_events(status, timestamp DESC);

-- ML Telemetry Events
CREATE TABLE IF NOT EXISTS ml_telemetry_events (
    id BIGSERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    event_type VARCHAR(50) NOT NULL, -- 'inference', 'training', 'deployment', 'drift_check', 'health'
    model_name VARCHAR(100) NOT NULL,
    model_version VARCHAR(50) NOT NULL,
    model_type VARCHAR(50) NOT NULL,
    organization_id UUID REFERENCES organizations(org_id),
    user_id UUID REFERENCES users(id),
    request_id UUID,
    data JSONB NOT NULL
);

CREATE INDEX idx_ml_telemetry_events_timestamp ON ml_telemetry_events(timestamp DESC);
CREATE INDEX idx_ml_telemetry_events_model ON ml_telemetry_events(model_name, model_version, timestamp DESC);
CREATE INDEX idx_ml_telemetry_events_type ON ml_telemetry_events(event_type, timestamp DESC);
CREATE INDEX idx_ml_telemetry_events_org ON ml_telemetry_events(organization_id, timestamp DESC);

-- ML Evaluation Runs
CREATE TABLE IF NOT EXISTS ml_evaluation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_id VARCHAR(200) NOT NULL REFERENCES ml_model_registry(id),
    dataset_version VARCHAR(50) NOT NULL,
    evaluation_config JSONB NOT NULL,
    metrics JSONB NOT NULL, -- accuracy, macroF1, perClassF1, confusionMatrix
    predictions JSONB, -- Sample of predictions for analysis
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    evaluated_by UUID REFERENCES users(id)
);

CREATE INDEX idx_ml_evaluation_runs_model ON ml_evaluation_runs(model_id, evaluated_at DESC);

-- ML Model Cost Tracking (per organization per day)
CREATE TABLE IF NOT EXISTS ml_cost_daily (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(org_id),
    date DATE NOT NULL,
    total_inferences INTEGER NOT NULL DEFAULT 0,
    inferences_by_model JSONB NOT NULL DEFAULT '{}',
    inferences_by_route JSONB NOT NULL DEFAULT '{}',
    average_latency_ms NUMERIC(10,2),
    average_confidence NUMERIC(4,3),
    estimated_cost_usd NUMERIC(12,6) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(organization_id, date)
);

CREATE INDEX idx_ml_cost_daily_org_date ON ml_cost_daily(organization_id, date DESC);