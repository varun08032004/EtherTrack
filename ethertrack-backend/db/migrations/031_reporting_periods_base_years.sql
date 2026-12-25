-- 031_reporting_periods_base_years.sql
-- Reporting Periods and Base Year Management
-- GHGP-compliant temporal boundaries and recalculation tracking

BEGIN;

-- Reporting Periods (fiscal years, calendar years, custom periods)
CREATE TABLE IF NOT EXISTS reporting_periods (
    period_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id            UUID NOT NULL REFERENCES organizations(org_id),
    bu_id             UUID REFERENCES business_units(bu_id),  -- Null = org-level
    name              VARCHAR(200) NOT NULL,  -- 'FY 2024-25', 'CY 2024', 'H1 2024'
    code              VARCHAR(50),  -- 'FY25', 'CY24', 'H1-24'
    period_type       VARCHAR(50) NOT NULL,  -- 'fiscal_year', 'calendar_year', 'quarter', 'month', 'custom'
    year              INTEGER NOT NULL,  -- 2024, 2025, etc.
    quarter           INTEGER,  -- 1, 2, 3, 4 (if quarterly)
    month             INTEGER,  -- 1-12 (if monthly)
    start_date        DATE NOT NULL,
    end_date          DATE NOT NULL,
    -- GHGP alignment
    is_ghgp_reporting_period BOOLEAN DEFAULT TRUE,  -- Main annual reporting period
    is_base_year_period BOOLEAN DEFAULT FALSE,  -- Marks the base year
    -- Status
    status            VARCHAR(50) DEFAULT 'open',  -- 'open', 'closed', 'locked', 'archived'
    closed_by         UUID REFERENCES users(id),
    closed_at         TIMESTAMP,
    locked_by         UUID REFERENCES users(id),
    locked_at         TIMESTAMP,
    -- Metadata
    created_by        UUID REFERENCES users(id),
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW(),
    UNIQUE (org_id, bu_id, code)
);

-- Base Years (GHGP base year management with recalculation triggers)
CREATE TABLE IF NOT EXISTS base_years (
    base_year_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id            UUID NOT NULL REFERENCES organizations(org_id),
    bu_id             UUID REFERENCES business_units(bu_id),  -- Null = org-level base year
    year              INTEGER NOT NULL,  -- The base year (e.g., 2023)
    period_id         UUID REFERENCES reporting_periods(period_id),  -- Link to period
    -- Base year emissions (set when base year is established)
    scope1_base       NUMERIC(15,3) DEFAULT 0,
    scope2_location_base NUMERIC(15,3) DEFAULT 0,
    scope2_market_base NUMERIC(15,3) DEFAULT 0,
    scope3_base       NUMERIC(15,3) DEFAULT 0,
    total_base        NUMERIC(15,3) GENERATED ALWAYS AS (
        scope1_base + scope2_location_base + scope3_base
    ) STORED,
    -- Recalculation policy
    recalculation_policy JSONB NOT NULL DEFAULT '{
        "structural_change_threshold_pct": 5.0,
        "methodology_change_trigger": true,
        "factor_version_change_trigger": true,
        "factor_version_change_threshold_pct": 1.0,
        "significance_threshold_pct": 5.0,
        "recalculate_scope3": false
    }',
    -- Status
    is_active         BOOLEAN DEFAULT TRUE,
    established_by    UUID REFERENCES users(id),
    established_at    TIMESTAMP DEFAULT NOW(),
    last_recalculated_at TIMESTAMP,
    last_recalculated_by UUID REFERENCES users(id),
    -- Metadata
    created_by        UUID REFERENCES users(id),
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW(),
    UNIQUE (org_id, bu_id, year)
);

-- Base Year Recalculation Log (audit trail for every recalculation)
CREATE TABLE IF NOT EXISTS base_year_recalculations (
    recalc_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    base_year_id      UUID NOT NULL REFERENCES base_years(base_year_id),
    trigger_type      VARCHAR(50) NOT NULL,  -- 'structural_change', 'methodology_change', 'factor_version_change', 'manual', 'error_correction'
    trigger_details   JSONB NOT NULL,  -- What changed, thresholds crossed, etc.
    -- Emissions before recalculation
    scope1_before     NUMERIC(15,3),
    scope2_location_before NUMERIC(15,3),
    scope2_market_before NUMERIC(15,3),
    scope3_before     NUMERIC(15,3),
    -- Emissions after recalculation
    scope1_after      NUMERIC(15,3),
    scope2_location_after NUMERIC(15,3),
    scope2_market_after NUMERIC(15,3),
    scope3_after      NUMERIC(15,3),
    -- Change percentages
    scope1_change_pct NUMERIC(6,2),
    scope2_location_change_pct NUMERIC(6,2),
    scope2_market_change_pct NUMERIC(6,2),
    scope3_change_pct NUMERIC(6,2),
    total_change_pct  NUMERIC(6,2),
    -- Approval
    status            VARCHAR(50) DEFAULT 'pending',  -- 'pending', 'approved', 'rejected'
    requested_by      UUID REFERENCES users(id),
    requested_at      TIMESTAMP DEFAULT NOW(),
    approved_by       UUID REFERENCES users(id),
    approved_at       TIMESTAMP,
    rejected_by       UUID REFERENCES users(id),
    rejected_at       TIMESTAMP,
    rejection_reason  TEXT,
    -- Metadata
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW()
);

-- Structural Changes Log (triggers for base year recalculation)
CREATE TABLE IF NOT EXISTS structural_changes (
    change_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id            UUID NOT NULL REFERENCES organizations(org_id),
    bu_id             UUID REFERENCES business_units(bu_id),
    change_type       VARCHAR(50) NOT NULL,  -- 'acquisition', 'divestment', 'facility_add', 'facility_remove', 'merger', 'demerger', 'outsourcing', 'insourcing', 'boundary_change'
    description       TEXT NOT NULL,
    affected_entities JSONB,  -- List of facilities, BUs, assets affected
    -- Estimated emissions impact
    estimated_scope1_change NUMERIC(15,3),
    estimated_scope2_change NUMERIC(15,3),
    estimated_scope3_change NUMERIC(15,3),
    estimated_total_change_pct NUMERIC(6,2),
    -- GHGP significance
    exceeds_threshold BOOLEAN,  -- Whether it exceeds recalculation threshold
    threshold_pct     NUMERIC(5,2),  -- Threshold at time of change
    -- Resolution
    status            VARCHAR(50) DEFAULT 'identified',  -- 'identified', 'assessed', 'recalculation_triggered', 'recalculation_completed', 'no_action_required'
    assessed_by       UUID REFERENCES users(id),
    assessed_at       TIMESTAMP,
    triggered_recalc_id UUID REFERENCES base_year_recalculations(recalc_id),
    -- Metadata
    identified_by     UUID REFERENCES users(id),
    identified_at     TIMESTAMP DEFAULT NOW(),
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW()
);

-- Methodology Versions (for tracking which methodology version was used per period)
CREATE TABLE IF NOT EXISTS methodology_versions (
    version_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_code     VARCHAR(50) NOT NULL REFERENCES methodology_templates(template_code),
    version           VARCHAR(50) NOT NULL,  -- '1.0', '2024.1', etc.
    effective_from    DATE NOT NULL,
    effective_to      DATE,
    changes_summary   TEXT,
    ghgp_alignment    JSONB,  -- Which GHGP chapters/sections covered
    iso_alignment     JSONB,  -- ISO 14064 alignment
    is_active         BOOLEAN DEFAULT TRUE,
    created_by        UUID REFERENCES users(id),
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW(),
    UNIQUE (template_code, version)
);

-- Period-Methodology Mapping (which methodology version used for which period)
CREATE TABLE IF NOT EXISTS period_methodology_mapping (
    mapping_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id         UUID NOT NULL REFERENCES reporting_periods(period_id),
    methodology_version_id UUID NOT NULL REFERENCES methodology_versions(version_id),
    is_default        BOOLEAN DEFAULT TRUE,
    scope_override    JSONB,  -- Per-scope methodology overrides
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW(),
    UNIQUE (period_id, methodology_version_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_reporting_periods_org ON reporting_periods(org_id);
CREATE INDEX IF NOT EXISTS idx_reporting_periods_bu ON reporting_periods(bu_id);
CREATE INDEX IF NOT EXISTS idx_reporting_periods_year ON reporting_periods(year);
CREATE INDEX IF NOT EXISTS idx_reporting_periods_dates ON reporting_periods(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_reporting_periods_status ON reporting_periods(status);
CREATE INDEX IF NOT EXISTS idx_base_years_org ON base_years(org_id);
CREATE INDEX IF NOT EXISTS idx_base_years_bu ON base_years(bu_id);
CREATE INDEX IF NOT EXISTS idx_base_years_year ON base_years(year);
CREATE INDEX IF NOT EXISTS idx_base_years_active ON base_years(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_base_year_recalculations_base ON base_year_recalculations(base_year_id);
CREATE INDEX IF NOT EXISTS idx_base_year_recalculations_status ON base_year_recalculations(status);
CREATE INDEX IF NOT EXISTS idx_structural_changes_org ON structural_changes(org_id);
CREATE INDEX IF NOT EXISTS idx_structural_changes_bu ON structural_changes(bu_id);
CREATE INDEX IF NOT EXISTS idx_structural_changes_status ON structural_changes(status);
CREATE INDEX IF NOT EXISTS idx_methodology_versions_template ON methodology_versions(template_code);
CREATE INDEX IF NOT EXISTS idx_period_methodology_period ON period_methodology_mapping(period_id);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_reporting_periods_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reporting_periods_updated_at ON reporting_periods;
CREATE TRIGGER trg_reporting_periods_updated_at
BEFORE UPDATE ON reporting_periods
FOR EACH ROW EXECUTE FUNCTION update_reporting_periods_updated_at();

CREATE OR REPLACE FUNCTION update_base_years_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_base_years_updated_at ON base_years;
CREATE TRIGGER trg_base_years_updated_at
BEFORE UPDATE ON base_years
FOR EACH ROW EXECUTE FUNCTION update_base_years_updated_at();

CREATE OR REPLACE FUNCTION update_base_year_recalculations_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_base_year_recalculations_updated_at ON base_year_recalculations;
CREATE TRIGGER trg_base_year_recalculations_updated_at
BEFORE UPDATE ON base_year_recalculations
FOR EACH ROW EXECUTE FUNCTION update_base_year_recalculations_updated_at();

CREATE OR REPLACE FUNCTION update_structural_changes_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_structural_changes_updated_at ON structural_changes;
CREATE TRIGGER trg_structural_changes_updated_at
BEFORE UPDATE ON structural_changes
FOR EACH ROW EXECUTE FUNCTION update_structural_changes_updated_at();

CREATE OR REPLACE FUNCTION update_methodology_versions_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_methodology_versions_updated_at ON methodology_versions;
CREATE TRIGGER trg_methodology_versions_updated_at
BEFORE UPDATE ON methodology_versions
FOR EACH ROW EXECUTE FUNCTION update_methodology_versions_updated_at();

CREATE OR REPLACE FUNCTION update_period_methodology_mapping_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_period_methodology_mapping_updated_at ON period_methodology_mapping;
CREATE TRIGGER trg_period_methodology_mapping_updated_at
BEFORE UPDATE ON period_methodology_mapping
FOR EACH ROW EXECUTE FUNCTION update_period_methodology_mapping_updated_at();

-- Function to validate reporting period dates
CREATE OR REPLACE FUNCTION validate_reporting_period_dates()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.end_date <= NEW.start_date THEN
        RAISE EXCEPTION 'Reporting period end_date must be after start_date';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_reporting_period_dates ON reporting_periods;
CREATE TRIGGER trg_validate_reporting_period_dates
BEFORE INSERT OR UPDATE ON reporting_periods
FOR EACH ROW EXECUTE FUNCTION validate_reporting_period_dates();

-- Function to validate base year recalculation thresholds
CREATE OR REPLACE FUNCTION check_base_year_recalculation_trigger()
RETURNS TRIGGER AS $$
DECLARE
    policy JSONB;
    total_change NUMERIC;
BEGIN
    -- This would be called after structural changes are assessed
    -- Actual recalculation triggering logic would be in application layer
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMIT;