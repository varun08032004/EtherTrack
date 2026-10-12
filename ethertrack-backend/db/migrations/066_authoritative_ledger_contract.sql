-- 066_authoritative_ledger_contract.sql
-- Milestone 5.10.2: Authoritative GHG Ledger Contract Enforcement
-- Adds exactly-once constraint, lifecycle classification, chain/audit integration

-- ─────────────────────────────────────────────────────────────────────────────
-- FIX EXISTING TRIGGER FUNCTION - Remove invalid ERRCODE
-- ─────────────────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_prevent_ghg_ledger_mutation ON ghg_ledger;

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
    field_name TEXT;
    is_distinct BOOLEAN;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Prevent any change to immutable fields on POSTED entries
        IF OLD.state = 'POSTED' THEN
            FOREACH field_name IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field_name, field_name)
                USING OLD, NEW
                INTO is_distinct;
                
                IF is_distinct THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on POSTED ledger entry %', field_name, OLD.ledger_id;
                END IF;
            END LOOP;
            
            -- State transitions: POSTED -> REVERSED/SUPERSEDED allowed, but not back
            IF OLD.state = 'POSTED' AND NEW.state = 'POSTED' THEN
                -- Allow if only updated_at changed (handled by trigger below)
            ELSIF OLD.state = 'POSTED' AND NEW.state IN ('REVERSED', 'SUPERSEDED') THEN
                -- Valid state transition - require reversal/supersession reason
                IF NEW.reversal_reason IS NULL AND NEW.supersession_reason IS NULL THEN
                    RAISE EXCEPTION 'State transition from POSTED to % requires reversal_reason or supersession_reason', NEW.state;
                END IF;
            ELSIF OLD.state IN ('REVERSED', 'SUPERSEDED') THEN
                -- Terminal states - no further transitions
                RAISE EXCEPTION 'Ledger entry in state % is terminal and cannot be modified', OLD.state;
            END IF;
        END IF;
    END IF;
    
    -- Prevent deletion of any ledger entry (runs on both UPDATE and DELETE)
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'GHG Ledger entries cannot be deleted';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_prevent_ghg_ledger_mutation
    BEFORE UPDATE OR DELETE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation();

-- ─────────────────────────────────────────────────────────────────────────────
-- EXACTLY-ONCE LEDGER IDEMPOTENCY - Database-enforced uniqueness
-- ─────────────────────────────────────────────────────────────────────────────
-- Ensure exactly one POSTED ledger entry per calculation_id
-- This is the authoritative identity: one calculation = one ledger entry
CREATE UNIQUE INDEX IF NOT EXISTS unq_ghg_ledger_calculation_posted
    ON ghg_ledger (calculation_id)
    WHERE state = 'POSTED';

-- ─────────────────────────────────────────────────────────────────────────────
-- LEDGER LIFECYCLE CLASSIFICATION
-- ─────────────────────────────────────────────────────────────────────────────
-- Add explicit classification for historical vs authoritative entries
CREATE TYPE ghg_ledger_classification AS ENUM (
    'AUTHORITATIVE',        -- Valid SUCCESS calculation, fully compliant
    'NON_AUTHORITATIVE',    -- Historical/test data, not authoritative
    'SUPERSEDED',           -- Superseded by recalculation
    'REVERSED',             -- Reversed by correction
    'INVALID_HISTORICAL'    -- Cannot be validated (orphaned, missing calculation, etc.)
);

ALTER TABLE ghg_ledger
    ADD COLUMN IF NOT EXISTS classification ghg_ledger_classification DEFAULT 'NON_AUTHORITATIVE';

-- Classify existing entries
UPDATE ghg_ledger
SET classification = CASE
    WHEN state = 'POSTED' 
         AND EXISTS (
             SELECT 1 FROM emission_calculations ec
             WHERE ec.calculation_id = ghg_ledger.calculation_id
               AND ec.status = 'SUCCESS'
         )
         AND co2e = (SELECT ec.co2e FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND factor_version_id = (SELECT ec.factor_version_id FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND calculation_hash = (SELECT ec.calculation_hash FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND organization_id = (SELECT ec.org_id FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
    THEN 'AUTHORITATIVE'::ghg_ledger_classification
    WHEN state = 'REVERSED'
    THEN 'REVERSED'::ghg_ledger_classification
    WHEN state = 'SUPERSEDED'
    THEN 'SUPERSEDED'::ghg_ledger_classification
    ELSE 'INVALID_HISTORICAL'::ghg_ledger_classification
END
WHERE classification IS NULL OR classification = 'NON_AUTHORITATIVE';

-- ─────────────────────────────────────────────────────────────────────────────
-- GHG LEDGER CHAIN INTEGRATION
-- ─────────────────────────────────────────────────────────────────────────────
-- Trigger function to create chain entry on ledger insert
CREATE OR REPLACE FUNCTION create_ghg_ledger_chain_entry()
RETURNS TRIGGER AS $$
DECLARE
    v_hash TEXT;
    v_prev_hash TEXT;
    v_scope_id TEXT;
    v_year INT;
    v_user_id UUID;
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Get previous hash for this organization/year
        v_scope_id := NEW.organization_id::TEXT;
        v_year := EXTRACT(YEAR FROM NEW.activity_date)::INT;
        
        SELECT hash INTO v_prev_hash
        FROM ghg_ledger_chain
        WHERE scope_id = v_scope_id AND year = v_year
        ORDER BY created_at DESC
        LIMIT 1;
        
        IF v_prev_hash IS NULL THEN
            v_prev_hash := repeat('0', 64);
        END IF;
        
        -- Get user_id from posted_by or organization
        v_user_id := NEW.posted_by;
        IF v_user_id IS NULL THEN
            SELECT org_id INTO v_user_id FROM organizations WHERE org_id = NEW.organization_id LIMIT 1;
        END IF;
        
        -- Compute hash (using pgcrypto digest function)
        v_hash := encode(
            digest(
                'sha256',
                NEW.ledger_id::TEXT || NEW.calculation_id::TEXT || NEW.organization_id::TEXT || 
                NEW.co2e::TEXT || NEW.state || COALESCE(v_prev_hash, '')
            ),
            'hex'
        );
        
        INSERT INTO ghg_ledger_chain (
            user_id,
            scope_id,
            year,
            action,
            record_count,
            record_ids,
            activities,
            co2e_delta,
            actor,
            hash,
            prev_hash
        ) VALUES (
            v_user_id,
            v_scope_id,
            v_year,
            'LEDGER_POST',
            1,
            ARRAY[NEW.ledger_id::TEXT],
            ARRAY[NEW.canonical_activity_type],
            NEW.co2e,
            COALESCE(NEW.posted_by::TEXT, 'system'),
            v_hash,
            v_prev_hash
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_ghg_ledger_chain ON ghg_ledger;
CREATE TRIGGER trg_ghg_ledger_chain
    AFTER INSERT ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION create_ghg_ledger_chain_entry();

-- ─────────────────────────────────────────────────────────────────────────────
-- GHG AUDIT LOG INTEGRATION
-- ─────────────────────────────────────────────────────────────────────────────
-- Trigger function to create audit log entry on ledger insert/update
CREATE OR REPLACE FUNCTION create_ghg_audit_log_entry()
RETURNS TRIGGER AS $$
DECLARE
    v_hash TEXT;
    v_prev_hash TEXT;
    v_action TEXT;
    v_message TEXT;
    v_meta JSONB;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_action := 'LEDGER_POST';
        v_message := 'Authoritative ledger entry posted for calculation ' || NEW.calculation_id;
        v_meta := jsonb_build_object(
            'ledger_id', NEW.ledger_id,
            'calculation_id', NEW.calculation_id,
            'organization_id', NEW.organization_id,
            'co2e', NEW.co2e,
            'ghg_scope', NEW.ghg_scope,
            'canonical_activity_type', NEW.canonical_activity_type,
            'factor_id', NEW.factor_id,
            'factor_version_id', NEW.factor_version_id,
            'calculation_hash', NEW.calculation_hash,
            'input_hash', NEW.input_hash
        );
    ELSIF TG_OP = 'UPDATE' AND OLD.state = 'POSTED' AND NEW.state IN ('REVERSED', 'SUPERSEDED') THEN
        v_action := CASE WHEN NEW.state = 'REVERSED' THEN 'LEDGER_REVERSE' ELSE 'LEDGER_SUPERSEDE' END;
        v_message := 'Ledger entry ' || OLD.ledger_id || ' ' || NEW.state || ' for calculation ' || OLD.calculation_id;
        v_meta := jsonb_build_object(
            'ledger_id', OLD.ledger_id,
            'calculation_id', OLD.calculation_id,
            'old_state', OLD.state,
            'new_state', NEW.state,
            'reversal_reason', NEW.reversal_reason,
            'supersession_reason', NEW.supersession_reason,
            'reversed_by', NEW.reversed_by,
            'superseded_by', NEW.superseded_by
        );
    ELSE
        RETURN NEW;
    END IF;
    
    -- Get previous hash
    SELECT hash INTO v_prev_hash
    FROM ghg_audit_log
    WHERE scope_id = NEW.organization_id::TEXT
    ORDER BY created_at DESC
    LIMIT 1;
    
    IF v_prev_hash IS NULL THEN
        v_prev_hash := repeat('0', 64);
    END IF;
    
    v_hash := encode(
        digest(
            'sha256',
            v_action || NEW.ledger_id::TEXT || NEW.calculation_id::TEXT || 
            COALESCE(v_prev_hash, '') || NOW()::TEXT
        ),
        'hex'
    );
    
    INSERT INTO ghg_audit_log (
        user_id,
        scope_id,
        year,
        action,
        message,
        meta,
        hash,
        prev_hash,
        chain_status
    ) VALUES (
        COALESCE(NEW.posted_by, NEW.reversed_by, NEW.superseded_by, (SELECT org_id FROM organizations WHERE org_id = NEW.organization_id LIMIT 1)),
        NEW.organization_id::TEXT,
        EXTRACT(YEAR FROM NEW.activity_date)::INT,
        v_action,
        v_message,
        v_meta,
        v_hash,
        v_prev_hash,
        'pending'
    );
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_ghg_audit_log ON ghg_ledger;
CREATE TRIGGER trg_ghg_audit_log
    AFTER INSERT OR UPDATE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION create_ghg_audit_log_entry();

-- ─────────────────────────────────────────────────────────────────────────────
-- RECONCILIATION VIEW - Updated with classification (preserve original column names)
-- ─────────────────────────────────────────────────────────────────────────────
DROP VIEW IF EXISTS ghg_ledger_reconciliation;

CREATE VIEW ghg_ledger_reconciliation AS
SELECT 
    -- Calculations side
    (SELECT COUNT(*) FROM emission_calculations WHERE status = 'SUCCESS') AS calculations_total,
    (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED' AND classification = 'AUTHORITATIVE') AS authoritative_ledger_entries,
    (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED') AS ledger_entries_total,
    (SELECT COUNT(*) FROM emission_calculations ec 
     WHERE ec.status = 'SUCCESS' 
       AND NOT EXISTS (SELECT 1 FROM ghg_ledger gl WHERE gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED' AND gl.classification = 'AUTHORITATIVE')
    ) AS unposted_calculations,
    (SELECT COUNT(*) FROM ghg_ledger gl 
     WHERE gl.state = 'POSTED' 
       AND gl.classification = 'INVALID_HISTORICAL'
    ) AS invalid_historical_entries,
    (SELECT COUNT(*) FROM ghg_ledger gl 
     WHERE gl.state = 'POSTED' 
       AND gl.classification = 'NON_AUTHORITATIVE'
    ) AS non_authoritative_entries,
    (SELECT COUNT(*) FROM ghg_ledger gl 
     WHERE gl.state = 'POSTED' 
       AND NOT EXISTS (SELECT 1 FROM emission_calculations ec WHERE ec.calculation_id = gl.calculation_id AND ec.status = 'SUCCESS')
    ) AS orphaned_ledger_entries,
    (SELECT COUNT(*) - COUNT(DISTINCT calculation_id) FROM ghg_ledger WHERE state = 'POSTED' AND classification = 'AUTHORITATIVE') AS duplicate_ledger_entries,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED' AND gl.classification = 'AUTHORITATIVE'
     WHERE ec.co2e IS DISTINCT FROM gl.co2e
    ) AS amount_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED' AND gl.classification = 'AUTHORITATIVE'
     WHERE ec.factor_version_id IS DISTINCT FROM gl.factor_version_id
    ) AS factor_version_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED' AND gl.classification = 'AUTHORITATIVE'
     WHERE ec.calculation_hash::text IS DISTINCT FROM gl.calculation_hash::text
    ) AS hash_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED' AND gl.classification = 'AUTHORITATIVE'
     WHERE ec.org_id IS DISTINCT FROM gl.organization_id
        OR ec.date IS DISTINCT FROM gl.activity_date
    ) AS dimension_mismatches;

COMMIT;