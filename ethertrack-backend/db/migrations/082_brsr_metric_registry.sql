-- 082_brsr_metric_registry.sql
-- BRSR Core Metric Registry with SEBI applicability rules
-- Maps BRSR questions to canonical activity types, factor codes, and calculation logic

BEGIN;

-- BRSR Framework Versions
CREATE TABLE IF NOT EXISTS brsr_framework_versions (
    version_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version_code        VARCHAR(50) UNIQUE NOT NULL,  -- 'SEBI_BRSR_CORE_2024', 'SEBI_BRSR_2023'
    name                VARCHAR(200) NOT NULL,
    description         TEXT,
    regulator           VARCHAR(100) DEFAULT 'SEBI',
    effective_from      DATE NOT NULL,
    effective_to        DATE,
    is_active           BOOLEAN DEFAULT TRUE,
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW()
);

INSERT INTO brsr_framework_versions (version_code, name, description, effective_from, effective_to) VALUES
('SEBI_BRSR_CORE_2024', 'SEBI BRSR Core (Dec 2024 ISF Circular)', 'BRSR Core with 9 Essential + Leadership indicators per principle', '2024-12-01', NULL),
('SEBI_BRSR_2023', 'SEBI BRSR Full (2023)', 'Full BRSR format with all principles and indicators', '2023-04-01', '2024-11-30')
ON CONFLICT (version_code) DO NOTHING;

-- BRSR Indicator Types
DO $$ BEGIN
    CREATE TYPE brsr_indicator_type AS ENUM ('ESSENTIAL', 'LEADERSHIP');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- BRSR Metric Registry - Core mapping table
CREATE TABLE IF NOT EXISTS brsr_metrics (
    metric_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    framework_version_id UUID NOT NULL REFERENCES brsr_framework_versions(version_id),
    principle_id        VARCHAR(10) NOT NULL,  -- 'P1', 'P2', ..., 'P9'
    question_number     VARCHAR(20) NOT NULL,  -- e.g., 'P6-E-1', 'P6-L-3'
    indicator_type      brsr_indicator_type NOT NULL,
    title               VARCHAR(500) NOT NULL,
    description         TEXT,
    -- Applicability
    applicability       VARCHAR(50) DEFAULT 'ALL',  -- 'ALL', 'TOP_1000', 'TOP_500', 'LISTED', 'HIGH_IMPACT'
    applicability_threshold JSONB,  -- e.g., {"metric": "revenue_cr", "threshold": 1000, "operator": ">="}
    -- Calculation mapping
    canonical_activity_types TEXT[] NOT NULL,  -- e.g., ['GRID_ELECTRICITY', 'DIESEL_COMBUSTION']
    factor_codes          TEXT[],  -- e.g., ['IN-GRID-AVG-2024', 'IN-DIESEL-HSD-STATIONARY-2024']
    ghg_scopes            INTEGER[] DEFAULT '{1,2}',  -- Which GHG scopes this metric covers
    scope_3_categories    TEXT[],  -- For Scope 3 metrics
    -- Aggregation
    aggregation_method    VARCHAR(50) DEFAULT 'SUM',  -- 'SUM', 'WEIGHTED_AVG', 'COUNT', 'MAX', 'MIN'
    unit_of_measure       VARCHAR(50),  -- 'tCO2e', 'kWh', 'L', 'percentage'
    -- Data quality
    default_quality_tier  VARCHAR(20) DEFAULT 'ESTIMATED',  -- 'MEASURED', 'ESTIMATED', 'DERIVED', 'ASSUMED'
    uncertainty_pct       NUMERIC(5,2),
    -- Computation
    calculation_formula   TEXT,  -- Human-readable formula
    calculation_logic     JSONB,  -- Structured logic for auto-computation
    -- Dependencies
    depends_on_metrics    UUID[],  -- Other metric_ids this depends on
    -- Metadata
    is_mandatory          BOOLEAN DEFAULT TRUE,
    sort_order            INTEGER DEFAULT 0,
    is_active             BOOLEAN DEFAULT TRUE,
    created_at            TIMESTAMP DEFAULT NOW(),
    updated_at            TIMESTAMP DEFAULT NOW(),
    UNIQUE (framework_version_id, question_number)
);

-- BRSR Metric Values - Actual reported values per organization/period
CREATE TABLE IF NOT EXISTS brsr_metric_values (
    value_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    metric_id           UUID NOT NULL REFERENCES brsr_metrics(metric_id),
    organization_id     UUID NOT NULL REFERENCES organizations(org_id),
    reporting_period_id UUID NOT NULL REFERENCES reporting_periods(period_id),
    value               NUMERIC(20, 6),
    unit                VARCHAR(50),
    -- Provenance
    source_calculation_ids UUID[],  -- Links to emission_calculations
    source_ledger_ids   UUID[],  -- Links to ghg_ledger
    data_quality_tier   VARCHAR(20),
    uncertainty_pct     NUMERIC(5,2),
    estimation_method   TEXT,
    -- Approval
    status              VARCHAR(50) DEFAULT 'DRAFT',  -- 'DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'LOCKED'
    prepared_by         UUID REFERENCES users(id),
    reviewed_by         UUID REFERENCES users(id),
    approved_by         UUID REFERENCES users(id),
    prepared_at         TIMESTAMP,
    reviewed_at         TIMESTAMP,
    approved_at         TIMESTAMP,
    -- Metadata
    metadata            JSONB,
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW(),
    UNIQUE (metric_id, organization_id, reporting_period_id)
);

-- Value-Chain Partner Registry
CREATE TABLE IF NOT EXISTS value_chain_partners (
    partner_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(org_id),
    partner_name        VARCHAR(300) NOT NULL,
    partner_type        VARCHAR(50) NOT NULL,  -- 'UPSTREAM', 'DOWNSTREAM', 'BOTH'
    partner_category    VARCHAR(100),  -- 'SUPPLIER', 'CUSTOMER', 'LOGISTICS', 'WASTE_HANDLER', etc.
    -- Identification
    gstin               VARCHAR(20),
    pan                 VARCHAR(20),
    cin                 VARCHAR(30),
    -- Location
    country             VARCHAR(100) DEFAULT 'INDIA',
    state               VARCHAR(100),
    city                VARCHAR(100),
    -- Relationship
    relationship_start  DATE,
    relationship_end    DATE,
    is_active           BOOLEAN DEFAULT TRUE,
    -- Materiality scoring
    annual_spend_inr    NUMERIC(20, 2),
    annual_volume       NUMERIC(20, 6),
    volume_unit         VARCHAR(50),
    estimated_emissions_tco2e NUMERIC(20, 6),
    emissions_data_quality VARCHAR(20) DEFAULT 'ASSUMED',
    -- Scope 3 mapping
    scope_3_categories  TEXT[],  -- e.g., ['UPSTREAM_TRANSPORT', 'PURCHASED_GOODS_SERVICES']
    -- Data collection
    data_collection_method VARCHAR(50),  -- 'PRIMARY', 'SECONDARY', 'PROXY', 'NOT_COLLECTED'
    last_data_request   DATE,
    last_data_received  DATE,
    contact_person      VARCHAR(200),
    contact_email       VARCHAR(200),
    -- Metadata
    created_by          UUID REFERENCES users(id),
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW()
);

-- Materiality Threshold Configuration
CREATE TABLE IF NOT EXISTS materiality_thresholds (
    threshold_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(org_id),
    framework_version_id UUID NOT NULL REFERENCES brsr_framework_versions(version_id),
    -- Threshold definition
    metric              VARCHAR(50) NOT NULL,  -- 'spend', 'volume', 'emissions', 'revenue_pct'
    threshold_value     NUMERIC(20, 6) NOT NULL,
    threshold_operator  VARCHAR(10) NOT NULL DEFAULT '>=',  -- '>=', '>', '<=', '<', '='
    -- Scope
    applies_to_scope3_category TEXT[],  -- Empty = all Scope 3 categories
    -- Ranking
    ranking_method      VARCHAR(50) DEFAULT 'EMISSIONS_DESC',  -- 'EMISSIONS_DESC', 'SPEND_DESC', 'VOLUME_DESC', 'COMBINED_SCORE'
    -- Top-N selection
    top_n               INTEGER DEFAULT 30,  -- SEBI BRSR Core default
    -- Status
    is_active           BOOLEAN DEFAULT TRUE,
    is_default          BOOLEAN DEFAULT FALSE,
    effective_from      DATE DEFAULT CURRENT_DATE,
    effective_to        DATE,
    created_by          UUID REFERENCES users(id),
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW()
);

-- Materiality Assessment Results (computed)
CREATE TABLE IF NOT EXISTS partner_materiality_assessments (
    assessment_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(org_id),
    threshold_id        UUID NOT NULL REFERENCES materiality_thresholds(threshold_id),
    partner_id          UUID NOT NULL REFERENCES value_chain_partners(partner_id),
    reporting_period_id UUID NOT NULL REFERENCES reporting_periods(period_id),
    -- Scores
    spend_score         NUMERIC(20, 6),
    volume_score        NUMERIC(20, 6),
    emissions_score     NUMERIC(20, 6),
    combined_score      NUMERIC(20, 6),
    -- Ranking
    rank_position       INTEGER,
    is_material         BOOLEAN,
    is_top_n            BOOLEAN,
    -- Details
    score_breakdown     JSONB,
    assessed_at         TIMESTAMP DEFAULT NOW(),
    assessed_by         UUID REFERENCES users(id),
    UNIQUE (threshold_id, partner_id, reporting_period_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_brsr_metrics_framework ON brsr_metrics(framework_version_id);
CREATE INDEX IF NOT EXISTS idx_brsr_metrics_principle ON brsr_metrics(principle_id);
CREATE INDEX IF NOT EXISTS idx_brsr_metrics_indicator ON brsr_metrics(indicator_type);
CREATE INDEX IF NOT EXISTS idx_brsr_metrics_activity ON brsr_metrics USING GIN(canonical_activity_types);
CREATE INDEX IF NOT EXISTS idx_brsr_metric_values_org_period ON brsr_metric_values(organization_id, reporting_period_id);
CREATE INDEX IF NOT EXISTS idx_brsr_metric_values_metric ON brsr_metric_values(metric_id);
CREATE INDEX IF NOT EXISTS idx_vcp_org ON value_chain_partners(organization_id);
CREATE INDEX IF NOT EXISTS idx_vcp_type ON value_chain_partners(partner_type);
CREATE INDEX IF NOT EXISTS idx_vcp_scope3 ON value_chain_partners USING GIN(scope_3_categories);
CREATE INDEX IF NOT EXISTS idx_materiality_thresholds_org ON materiality_thresholds(organization_id);
CREATE INDEX IF NOT EXISTS idx_pma_org_period ON partner_materiality_assessments(organization_id, reporting_period_id);
CREATE INDEX IF NOT EXISTS idx_pma_rank ON partner_materiality_assessments(rank_position);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_brsr_framework_versions_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_brsr_framework_versions_updated_at ON brsr_framework_versions;
CREATE TRIGGER trg_brsr_framework_versions_updated_at BEFORE UPDATE ON brsr_framework_versions FOR EACH ROW EXECUTE FUNCTION update_brsr_framework_versions_updated_at();

CREATE OR REPLACE FUNCTION update_brsr_metrics_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_brsr_metrics_updated_at ON brsr_metrics;
CREATE TRIGGER trg_brsr_metrics_updated_at BEFORE UPDATE ON brsr_metrics FOR EACH ROW EXECUTE FUNCTION update_brsr_metrics_updated_at();

CREATE OR REPLACE FUNCTION update_brsr_metric_values_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_brsr_metric_values_updated_at ON brsr_metric_values;
CREATE TRIGGER trg_brsr_metric_values_updated_at BEFORE UPDATE ON brsr_metric_values FOR EACH ROW EXECUTE FUNCTION update_brsr_metric_values_updated_at();

CREATE OR REPLACE FUNCTION update_value_chain_partners_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_value_chain_partners_updated_at ON value_chain_partners;
CREATE TRIGGER trg_value_chain_partners_updated_at BEFORE UPDATE ON value_chain_partners FOR EACH ROW EXECUTE FUNCTION update_value_chain_partners_updated_at();

CREATE OR REPLACE FUNCTION update_materiality_thresholds_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_materiality_thresholds_updated_at ON materiality_thresholds;
CREATE TRIGGER trg_materiality_thresholds_updated_at BEFORE UPDATE ON materiality_thresholds FOR EACH ROW EXECUTE FUNCTION update_materiality_thresholds_updated_at();

COMMIT;