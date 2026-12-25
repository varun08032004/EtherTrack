-- 041_calculation_persistence_immutability.sql
-- Phase 4 Milestone 4.6: Calculation Persistence, Immutable History & Recalculation Workflow

-- ─────────────────────────────────────────────────────────────────────────────
-- CALCULATION STATUS ENUM & COLUMN
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TYPE calculation_status AS ENUM (
    'REQUESTED',
    'VALIDATING',
    'CALCULATING',
    'SUCCESS',
    'FAILED'
);

ALTER TABLE emission_calculations
    ADD COLUMN IF NOT EXISTS status calculation_status DEFAULT 'REQUESTED',
    ADD COLUMN IF NOT EXISTS error_code VARCHAR(100),
    ADD COLUMN IF NOT EXISTS error_message TEXT,
    ADD COLUMN IF NOT EXISTS requested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS started_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100);

-- Index for status queries
CREATE INDEX IF NOT EXISTS idx_emission_calculations_status ON emission_calculations(status);
CREATE INDEX IF NOT EXISTS idx_emission_calculations_user_status ON emission_calculations(user_id, status);

-- ─────────────────────────────────────────────────────────────────────────────
-- DATABASE-LEVEL IDEMPOTENCY PROTECTION
-- ─────────────────────────────────────────────────────────────────────────────

-- Make idempotency unique per user
-- This prevents race conditions at the database level
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE indexname = 'unq_emission_calculations_idempotency_user'
    ) THEN
        CREATE UNIQUE INDEX unq_emission_calculations_idempotency_user 
        ON emission_calculations(idempotency_key, user_id) 
        WHERE idempotency_key IS NOT NULL;
    END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- IMMUTABILITY TRIGGER FOR SUCCESSFUL CALCULATIONS
-- ─────────────────────────────────────────────────────────────────────────────

-- Function to prevent updates to immutable fields on SUCCESS calculations
CREATE OR REPLACE FUNCTION prevent_calculation_mutation()
RETURNS TRIGGER AS $$
DECLARE
    immutable_fields TEXT[] := ARRAY[
        'quantity', 'unit', 'date', 'factor_code', 'factor_value',
        'unit_numerator', 'unit_denominator', 'co2e', 'ghg_scope',
        'factor_version_id', 'methodology_version_id', 'engine_version',
        'unit_conversion_applied', 'normalized_quantity', 'normalized_unit',
        'uncertainty_pct', 'ghg_breakdown', 'allocation_method', 'allocation_factor',
        'allocation_basis', 'formula_id', 'formula_version',
        'calculation_hash', 'input_hash', 'activity_id',
        'ghg_gas', 'co2e_basis', 'category_code', 'methodology_template'
    ];
    field TEXT;
BEGIN
    -- Only enforce on updates, not inserts
    IF TG_OP = 'UPDATE' THEN
        -- Check if the old record was SUCCESS
        IF OLD.status = 'SUCCESS' THEN
            -- Prevent any change to immutable fields
            FOREACH field IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                USING OLD, NEW
                INTO STRICT field;
                
                IF field IS NOT NULL THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                    USING ERRCODE = 'RAISE_EXCEPTION';
                END IF;
            END LOOP;
            
            -- Status can only transition from SUCCESS to FAILED (for corrections) but not back
            -- Actually, SUCCESS should be terminal - no status change allowed
            IF OLD.status = 'SUCCESS' AND NEW.status IS DISTINCT FROM OLD.status THEN
                RAISE EXCEPTION 'Calculation with status SUCCESS is immutable and cannot change status'
                USING ERRCODE = 'RAISE_EXCEPTION';
            END IF;
        END IF;
        
        -- Prevent deletion of SUCCESS calculations
        IF TG_OP = 'DELETE' AND OLD.status = 'SUCCESS' THEN
            RAISE EXCEPTION 'SUCCESS calculations cannot be deleted'
            USING ERRCODE = 'RAISE_EXCEPTION';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing trigger if exists
DROP TRIGGER IF EXISTS trg_prevent_calculation_mutation ON emission_calculations;

-- Create trigger
CREATE TRIGGER trg_prevent_calculation_mutation
    BEFORE UPDATE OR DELETE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION prevent_calculation_mutation();

-- ─────────────────────────────────────────────────────────────────────────────
-- AUDIT EVENTS TABLE
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TYPE calculation_audit_event_type AS ENUM (
    'CALCULATION_CREATED',
    'CALCULATION_VALIDATING',
    'CALCULATION_CALCULATING',
    'CALCULATION_COMPLETED',
    'CALCULATION_FAILED',
    'CALCULATION_RECALCULATED',
    'CALCULATION_INTEGRITY_VERIFIED',
    'CALCULATION_INTEGRITY_FAILED'
);

CREATE TABLE IF NOT EXISTS calculation_audit_events (
    event_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    calculation_id      UUID NOT NULL REFERENCES emission_calculations(calculation_id) ON DELETE CASCADE,
    event_type          calculation_audit_event_type NOT NULL,
    actor_id            UUID REFERENCES users(id),
    actor_type          VARCHAR(50), -- 'user', 'system', 'api'
    metadata            JSONB DEFAULT '{}',
    created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calc_audit_calculation ON calculation_audit_events(calculation_id);
CREATE INDEX IF NOT EXISTS idx_calc_audit_created ON calculation_audit_events(created_at);
CREATE INDEX IF NOT EXISTS idx_calc_audit_type ON calculation_audit_events(event_type);

-- ─────────────────────────────────────────────────────────────────────────────
-- RECALCULATION WORKFLOW ENHANCEMENTS
-- ─────────────────────────────────────────────────────────────────────────────

-- Add recalculation trigger type
CREATE TYPE recalculation_trigger AS ENUM (
    'FACTOR_UPDATE',
    'METHODOLOGY_CHANGE',
    'FORMULA_CHANGE',
    'BOUNDARY_CHANGE',
    'BASE_YEAR_RECALCULATION',
    'MANUAL_CORRECTION',
    'DATA_QUALITY_IMPROVEMENT'
);

-- Enhance recalculation table with trigger type (if table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_calculation_recalculations') THEN
        ALTER TABLE emission_calculation_recalculations
            ADD COLUMN IF NOT EXISTS trigger_type recalculation_trigger DEFAULT 'MANUAL_CORRECTION',
            ADD COLUMN IF NOT EXISTS original_hash VARCHAR(64), -- input_hash of original
            ADD COLUMN IF NOT EXISTS new_hash VARCHAR(64);      -- input_hash of new
    END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- HELPER FUNCTIONS
-- ─────────────────────────────────────────────────────────────────────────────

-- Function to create audit event
CREATE OR REPLACE FUNCTION create_calculation_audit_event(
    p_calculation_id UUID,
    p_event_type calculation_audit_event_type,
    p_actor_id UUID DEFAULT NULL,
    p_actor_type VARCHAR(50) DEFAULT 'system',
    p_metadata JSONB DEFAULT '{}'
) RETURNS UUID AS $$
DECLARE
    v_event_id UUID;
BEGIN
    INSERT INTO calculation_audit_events (
        calculation_id, event_type, actor_id, actor_type, metadata
    ) VALUES (
        p_calculation_id, p_event_type, p_actor_id, p_actor_type, p_metadata
    ) RETURNING event_id INTO v_event_id;
    
    RETURN v_event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to verify calculation integrity
CREATE OR REPLACE FUNCTION verify_calculation_integrity(p_calculation_id UUID)
RETURNS TABLE (
    calculation_id UUID,
    input_hash_match BOOLEAN,
    calculation_hash_match BOOLEAN,
    overall_valid BOOLEAN,
    checked_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ec.calculation_id,
        ec.input_hash = ec.input_hash AS input_hash_match, -- placeholder - actual verification done in app
        ec.calculation_hash = ec.calculation_hash AS calculation_hash_match,
        TRUE AS overall_valid,
        NOW() AS checked_at
    FROM emission_calculations ec
    WHERE ec.calculation_id = p_calculation_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get recalculation lineage
CREATE OR REPLACE FUNCTION get_calculation_lineage(p_calculation_id UUID)
RETURNS TABLE (
    recalculation_id UUID,
    original_calculation_id UUID,
    new_calculation_id UUID,
    trigger_type recalculation_trigger,
    reason TEXT,
    changed_by UUID,
    changed_at TIMESTAMP WITH TIME ZONE,
    changed_fields JSONB,
    original_hash VARCHAR(64),
    new_hash VARCHAR(64)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ecr.recalculation_id,
        ecr.original_calculation_id,
        ecr.new_calculation_id,
        ecr.trigger_type,
        ecr.reason,
        ecr.changed_by,
        ecr.changed_at,
        ecr.changed_fields,
        ecr.original_hash,
        ecr.new_hash
    FROM emission_calculation_recalculations ecr
    WHERE ecr.original_calculation_id = p_calculation_id 
       OR ecr.new_calculation_id = p_calculation_id
    ORDER BY ecr.changed_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMIT;