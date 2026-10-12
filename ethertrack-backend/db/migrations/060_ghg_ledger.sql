-- 060_ghg_ledger.sql
-- Milestone 5.10: Authoritative GHG Ledger for Production Accounting
-- Immutable, per-calculation postings with full accounting dimensions

-- ─────────────────────────────────────────────────────────────────────────────
-- LEDGER STATE ENUM
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TYPE ghg_ledger_state AS ENUM (
    'POSTED',      -- Authoritative, immutable posting
    'REVERSED',    -- Reversed by explicit correction (lineage preserved)
    'SUPERSEDED'   -- Superseded by recalculation (lineage preserved)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- GHG LEDGER TABLE - Authoritative Accounting Record
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE ghg_ledger (
    -- Identity
    ledger_id             UUID PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
    calculation_id        UUID NOT NULL REFERENCES emission_calculations(calculation_id) ON DELETE RESTRICT,
    organization_id       UUID NOT NULL REFERENCES organizations(org_id) ON DELETE RESTRICT,
    facility_id           UUID REFERENCES facilities(facility_id) ON DELETE SET NULL,
    
    -- Ingestion Source Reference
    source_type           VARCHAR(20) NOT NULL CHECK (source_type IN ('MANUAL', 'CSV', 'EXCEL', 'AI', 'ERP', 'API')),
    source_job_id         UUID,  -- file_ingestion_jobs.job_id or similar
    source_row_number     INT,   -- row within source
    
    -- Accounting Dimensions
    reporting_period_id   UUID REFERENCES reporting_periods(period_id) ON DELETE SET NULL,
    activity_date         DATE NOT NULL,
    ghg_scope             INT NOT NULL CHECK (ghg_scope IN (1, 2, 3)),
    scope_3_category      VARCHAR(50),  -- e.g., 'UPSTREAM_TRANSPORT', 'BUSINESS_TRAVEL'
    canonical_activity_type VARCHAR(100) NOT NULL,  -- e.g., 'GRID_ELECTRICITY', 'DIESEL_COMBUSTION'
    emission_category     VARCHAR(100) NOT NULL,  -- e.g., 'Purchased Electricity', 'Stationary Combustion'
    geography             VARCHAR(10) DEFAULT 'GLOBAL',  -- e.g., 'INDIA', 'GLOBAL'
    
    -- Activity (Original & Normalized)
    original_quantity     NUMERIC(20, 6) NOT NULL,
    original_unit         VARCHAR(50) NOT NULL,
    normalized_quantity   NUMERIC(20, 6) NOT NULL,
    normalized_unit       VARCHAR(50) NOT NULL,
    unit_conversion       JSONB,  -- { from: "...", to: "...", factor: ..., method: "..." }
    
    -- Factor (Pinned at posting time)
    factor_id             UUID NOT NULL,
    factor_version_id     UUID NOT NULL,
    factor_code           VARCHAR(100) NOT NULL,
    factor_value          NUMERIC(20, 8) NOT NULL,
    factor_unit_numerator VARCHAR(50) NOT NULL,
    factor_unit_denominator VARCHAR(50) NOT NULL,
    factor_geography      VARCHAR(10) NOT NULL,
    factor_methodology    VARCHAR(50) NOT NULL,
    factor_effective_from DATE NOT NULL,
    factor_source         VARCHAR(50) NOT NULL,
    factor_gwp_basis      VARCHAR(50),
    factor_uncertainty_pct NUMERIC(5, 2),
    
    -- Calculation
    calculation_method    VARCHAR(50) NOT NULL DEFAULT 'ACTIVITY_FACTOR',
    engine_version        VARCHAR(20) NOT NULL,
    formula_id            VARCHAR(50),
    formula_version       VARCHAR(20),
    co2e                  NUMERIC(20, 6) NOT NULL,
    ghg_gas               VARCHAR(20) DEFAULT 'CO2',
    co2e_basis            VARCHAR(20) DEFAULT 'GWP100',
    uncertainty_pct       NUMERIC(5, 2),
    gas_breakdown         JSONB,
    allocation_method     VARCHAR(50),
    allocation_factor     NUMERIC(10, 6),
    allocation_basis      VARCHAR(50),
    
    -- Hashes & Provenance
    calculation_hash      VARCHAR(64) NOT NULL,
    input_hash            VARCHAR(64) NOT NULL,
    provenance_hash       VARCHAR(64),
    calculation_details   JSONB,  -- Full provenance from CalculationEngine
    
    -- Lifecycle
    state                 ghg_ledger_state NOT NULL DEFAULT 'POSTED',
    posted_at             TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    posted_by             UUID, -- REFERENCES users(id) - disabled due to duplicate id columns
    
    -- Correction/Reversal lineage
    reversed_by           UUID REFERENCES ghg_ledger(ledger_id),
    reversal_reason       TEXT,
    superseded_by         UUID REFERENCES ghg_ledger(ledger_id),
    supersession_reason   TEXT,
    
    -- Timestamps
    created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- INDEXES
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX idx_ghg_ledger_org_period ON ghg_ledger(organization_id, reporting_period_id);
CREATE INDEX idx_ghg_ledger_org_date ON ghg_ledger(organization_id, activity_date);
CREATE INDEX idx_ghg_ledger_facility_date ON ghg_ledger(facility_id, activity_date);
CREATE INDEX idx_ghg_ledger_calculation ON ghg_ledger(calculation_id);
CREATE INDEX idx_ghg_ledger_source_job ON ghg_ledger(source_job_id);
CREATE INDEX idx_ghg_ledger_scope ON ghg_ledger(ghg_scope);
CREATE INDEX idx_ghg_ledger_scope3_cat ON ghg_ledger(scope_3_category);
CREATE INDEX idx_ghg_ledger_activity ON ghg_ledger(canonical_activity_type);
CREATE INDEX idx_ghg_ledger_state ON ghg_ledger(state);
CREATE INDEX idx_ghg_ledger_posted ON ghg_ledger(posted_at);
CREATE INDEX idx_ghg_ledger_lineage ON ghg_ledger(reversed_by, superseded_by);

-- ─────────────────────────────────────────────────────────────────────────────
-- IMMUTABILITY TRIGGER - Prevent mutation of POSTED entries
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION prevent_ghg_ledger_mutation()
RETURNS TRIGGER AS $$
DECLARE
    immutable_fields TEXT[] := ARRAY[
        'calculation_id', 'organization_id', 'facility_id',
        'source_type', 'source_job_id', 'source_row_number',
        'reporting_period_id', 'activity_date', 'ghg_scope',
        'scope_3_category', 'canonical_activity_type', 'emission_category',
        'geography', 'original_quantity', 'original_unit',
        'normalized_quantity', 'normalized_unit', 'unit_conversion',
        'factor_id', 'factor_version_id', 'factor_code', 'factor_value',
        'factor_unit_numerator', 'factor_unit_denominator', 'factor_geography',
        'factor_methodology', 'factor_effective_from', 'factor_source',
        'factor_gwp_basis', 'factor_uncertainty_pct',
        'calculation_method', 'engine_version', 'formula_id', 'formula_version',
        'co2e', 'ghg_gas', 'co2e_basis', 'uncertainty_pct',
        'gas_breakdown', 'allocation_method', 'allocation_factor', 'allocation_basis',
        'calculation_hash', 'input_hash', 'provenance_hash',
        'calculation_details'
    ];
    field TEXT;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Prevent any change to immutable fields on POSTED entries
        IF OLD.state = 'POSTED' THEN
            FOREACH field IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                USING OLD, NEW
                INTO STRICT field;
                
                IF field IS NOT NULL THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on POSTED ledger entry %', field, OLD.ledger_id
                    USING ERRCODE = 'RAISE_EXCEPTION';
                END IF;
            END LOOP;
            
            -- State transitions: POSTED → REVERSED/SUPERSEDED allowed, but not back
            IF OLD.state = 'POSTED' AND NEW.state = 'POSTED' THEN
                -- Allow if only updated_at changed (handled by trigger below)
            ELSIF OLD.state = 'POSTED' AND NEW.state IN ('REVERSED', 'SUPERSEDED') THEN
                -- Valid state transition - require reversal/supersession reason
                IF NEW.reversal_reason IS NULL AND NEW.supersession_reason IS NULL THEN
                    RAISE EXCEPTION 'State transition from POSTED to % requires reversal_reason or supersession_reason', NEW.state
                    USING ERRCODE = 'RAISE_EXCEPTION';
                END IF;
            ELSIF OLD.state IN ('REVERSED', 'SUPERSEDED') THEN
                -- Terminal states - no further transitions
                RAISE EXCEPTION 'Ledger entry in state % is terminal and cannot be modified', OLD.state
                USING ERRCODE = 'RAISE_EXCEPTION';
            END IF;
        END IF;
        
        -- Prevent deletion of any ledger entry
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'GHG Ledger entries cannot be deleted'
            USING ERRCODE = 'RAISE_EXCEPTION';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_ghg_ledger_mutation ON ghg_ledger;
CREATE TRIGGER trg_prevent_ghg_ledger_mutation
    BEFORE UPDATE OR DELETE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation();

-- ─────────────────────────────────────────────────────────────────────────────
-- UPDATED_AT TRIGGER
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_ghg_ledger_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ghg_ledger_updated_at ON ghg_ledger;
CREATE TRIGGER trg_ghg_ledger_updated_at
    BEFORE UPDATE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION update_ghg_ledger_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- SIMPLE LEDGER POSTING FUNCTION - Application layer will handle data assembly
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION post_calculation_to_ghg_ledger(
    -- Required parameters (no defaults)
    p_calculation_id UUID,
    p_organization_id UUID,
    p_activity_date DATE,
    p_ghg_scope INT,
    p_canonical_activity_type VARCHAR(100),
    p_emission_category VARCHAR(100),
    p_original_quantity NUMERIC(20,6),
    p_original_unit VARCHAR(50),
    p_normalized_quantity NUMERIC(20,6),
    p_normalized_unit VARCHAR(50),
    p_factor_id UUID,
    p_factor_version_id UUID,
    p_factor_code VARCHAR(100),
    p_factor_value NUMERIC(20,8),
    p_factor_unit_numerator VARCHAR(50),
    p_factor_unit_denominator VARCHAR(50),
    p_factor_geography VARCHAR(10),
    p_factor_methodology VARCHAR(50),
    p_factor_effective_from DATE,
    p_factor_source VARCHAR(50),
    p_co2e NUMERIC(20,6),
    p_calculation_hash VARCHAR(64),
    p_input_hash VARCHAR(64),
    p_calculation_details JSONB,
    -- Optional parameters (with defaults)
    p_facility_id UUID DEFAULT NULL,
    p_source_type VARCHAR(20) DEFAULT 'API',
    p_source_job_id UUID DEFAULT NULL,
    p_source_row_number INT DEFAULT NULL,
    p_reporting_period_id UUID DEFAULT NULL,
    p_scope_3_category VARCHAR(50) DEFAULT NULL,
    p_geography VARCHAR(10) DEFAULT 'GLOBAL',
    p_unit_conversion JSONB DEFAULT NULL,
    p_factor_gwp_basis VARCHAR(50) DEFAULT 'GWP100',
    p_factor_uncertainty_pct NUMERIC(5,2) DEFAULT NULL,
    p_state ghg_ledger_state DEFAULT 'POSTED',
    p_posted_by UUID DEFAULT NULL
) RETURNS TABLE (
    ledger_id UUID,
    status TEXT
) AS $$
DECLARE
    v_ledger_id UUID;
    v_already_posted BOOLEAN := FALSE;
BEGIN
    -- 1. Check if already posted (idempotency)
    SELECT TRUE INTO v_already_posted
    FROM ghg_ledger
    WHERE calculation_id = p_calculation_id
      AND state = 'POSTED'
    LIMIT 1;
    
    IF v_already_posted THEN
        RETURN QUERY SELECT gen_random_uuid()::UUID, 'ALREADY_POSTED'::TEXT;
    END IF;
    
    -- 2. Insert ledger entry
    INSERT INTO ghg_ledger (
        calculation_id,
        organization_id,
        facility_id,
        source_type,
        source_job_id,
        source_row_number,
        reporting_period_id,
        activity_date,
        ghg_scope,
        scope_3_category,
        canonical_activity_type,
        emission_category,
        geography,
        original_quantity,
        original_unit,
        normalized_quantity,
        normalized_unit,
        unit_conversion,
        factor_id,
        factor_version_id,
        factor_code,
        factor_value,
        factor_unit_numerator,
        factor_unit_denominator,
        factor_geography,
        factor_methodology,
        factor_effective_from,
        factor_source,
        factor_gwp_basis,
        factor_uncertainty_pct,
        calculation_method,
        engine_version,
        formula_id,
        formula_version,
        co2e,
        ghg_gas,
        co2e_basis,
        uncertainty_pct,
        gas_breakdown,
        allocation_method,
        allocation_factor,
        allocation_basis,
        calculation_hash,
        input_hash,
        provenance_hash,
        calculation_details,
        state,
        posted_by
    ) VALUES (
        p_calculation_id,
        p_organization_id,
        p_facility_id,
        p_source_type,
        p_source_job_id,
        p_source_row_number,
        p_reporting_period_id,
        p_activity_date,
        p_ghg_scope,
        p_scope_3_category,
        p_canonical_activity_type,
        p_emission_category,
        p_geography,
        p_original_quantity,
        p_original_unit,
        p_normalized_quantity,
        p_normalized_unit,
        p_unit_conversion,
        p_factor_id,
        p_factor_version_id,
        p_factor_code,
        p_factor_value,
        p_factor_unit_numerator,
        p_factor_unit_denominator,
        p_factor_geography,
        p_factor_methodology,
        p_factor_effective_from,
        p_factor_source,
        p_factor_gwp_basis,
        p_factor_uncertainty_pct,
        p_calculation_method,
        p_engine_version,
        p_formula_id,
        p_formula_version,
        p_co2e,
        p_ghg_gas,
        p_co2e_basis,
        p_uncertainty_pct,
        p_gas_breakdown,
        p_allocation_method,
        p_allocation_factor,
        p_allocation_basis,
        p_calculation_hash,
        p_input_hash,
        p_provenance_hash,
        p_calculation_details,
        p_state,
        p_posted_by
    ) RETURNING ledger_id INTO v_ledger_id;
    
    RETURN QUERY SELECT v_ledger_id, 'POSTED'::TEXT;
    
EXCEPTION
    WHEN unique_violation THEN
        RETURN QUERY SELECT gen_random_uuid()::UUID, 'ALREADY_POSTED'::TEXT;
    WHEN OTHERS THEN
        RETURN QUERY SELECT gen_random_uuid()::UUID, 'ERROR: ' || SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─────────────────────────────────────────────────────────────────────────────
-- RECONCILIATION VIEW
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW ghg_ledger_reconciliation AS
SELECT 
    -- Calculations side
    (SELECT COUNT(*) FROM emission_calculations WHERE status = 'SUCCESS') AS calculations_total,
    (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED') AS ledger_entries_total,
    (SELECT COUNT(*) FROM emission_calculations ec 
     WHERE ec.status = 'SUCCESS' 
       AND NOT EXISTS (SELECT 1 FROM ghg_ledger gl WHERE gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED')
    ) AS unposted_calculations,
    (SELECT COUNT(*) FROM ghg_ledger gl 
     WHERE gl.state = 'POSTED' 
       AND NOT EXISTS (SELECT 1 FROM emission_calculations ec WHERE ec.calculation_id = gl.calculation_id AND ec.status = 'SUCCESS')
    ) AS orphaned_ledger_entries,
    (SELECT COUNT(*) - COUNT(DISTINCT calculation_id) FROM ghg_ledger WHERE state = 'POSTED') AS duplicate_ledger_entries,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.co2e IS DISTINCT FROM gl.co2e
    ) AS amount_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.factor_version_id IS DISTINCT FROM gl.factor_version_id
    ) AS factor_version_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.calculation_hash IS DISTINCT FROM gl.calculation_hash
    ) AS hash_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.org_id IS DISTINCT FROM gl.organization_id
        OR ec.date IS DISTINCT FROM gl.activity_date
    ) AS dimension_mismatches;

COMMIT;