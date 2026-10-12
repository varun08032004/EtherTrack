-- 2. IMMUTABILITY TRIGGER FOR emission_calculations
-- Mirrors ghg_ledger protection: prevent mutation of SUCCESS entries

-- Add state column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'emission_calculations' AND column_name = 'state'
    ) THEN
        ALTER TABLE emission_calculations ADD COLUMN state VARCHAR(20) DEFAULT 'SUCCESS';
    END IF;
END $$;

-- Add indexes for reconciliation
CREATE INDEX IF NOT EXISTS idx_emission_calculations_state ON emission_calculations(state);
CREATE INDEX IF NOT EXISTS idx_emission_calculations_calc_hash ON emission_calculations(calculation_hash);
CREATE INDEX IF NOT EXISTS idx_emission_calculations_input_hash ON emission_calculations(input_hash);

-- Immutability function
CREATE OR REPLACE FUNCTION prevent_emission_calculations_mutation()
RETURNS TRIGGER AS $$
DECLARE
    immutable_fields TEXT[] := ARRAY[
        'calculation_id', 'idempotency_key', 'org_id', 'user_id', 'category_code',
        'methodology_template', 'quantity', 'unit', 'date', 'factor_code',
        'factor_value', 'unit_numerator', 'unit_denominator', 'co2e',
        'ghg_scope', 'calculation_details', 'metadata', 'factor_version_id',
        'methodology_version_id', 'engine_version', 'unit_conversion_applied',
        'normalized_quantity', 'normalized_unit', 'uncertainty_pct',
        'ghg_breakdown', 'allocation_method', 'allocation_factor', 'allocation_basis',
        'verification_status', 'formula_id', 'formula_version', 'calculation_hash',
        'input_hash', 'activity_id', 'ghg_gas', 'co2e_basis', 'status'
    ];
    field TEXT;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Prevent any change to immutable fields on SUCCESS entries
        IF OLD.state = 'SUCCESS' THEN
            FOREACH field IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                USING OLD, NEW
                INTO STRICT field;
                
                IF field IS NOT NULL THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                    USING ERRCODE = 'RAISE_EXCEPTION';
                END IF;
            END LOOP;
            
            -- State transitions: SUCCESS -> FAILED/REVERSED allowed with reason, but not back to SUCCESS
            IF OLD.state = 'SUCCESS' AND NEW.state = 'SUCCESS' THEN
                -- Allow only updated_at change (handled by separate trigger)
            ELSIF OLD.state = 'SUCCESS' AND NEW.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
                -- Valid state transition
            ELSIF OLD.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
                -- Terminal states - no further transitions
                RAISE EXCEPTION 'Calculation in state % is terminal and cannot be modified', OLD.state
                USING ERRCODE = 'RAISE_EXCEPTION';
            END IF;
        END IF;
        
        -- Prevent deletion of any calculation entry
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'Emission calculations cannot be deleted'
            USING ERRCODE = 'RAISE_EXCEPTION';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_emission_calculations_mutation ON emission_calculations;
CREATE TRIGGER trg_prevent_emission_calculations_mutation
    BEFORE UPDATE OR DELETE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION prevent_emission_calculations_mutation();

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_emission_calculations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_emission_calculations_updated_at ON emission_calculations;
CREATE TRIGGER trg_emission_calculations_updated_at
    BEFORE UPDATE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION update_emission_calculations_updated_at();

-- ============================================================
-- 3. ENHANCED RECONCILIATION VIEW
-- Add calculation immutability checks
-- ============================================================
DROP VIEW IF EXISTS ghg_ledger_reconciliation CASCADE;

CREATE VIEW ghg_ledger_reconciliation AS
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
    ) AS dimension_mismatches,
    -- Calculation integrity checks
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND calculation_hash IS NULL) AS missing_calc_hash,
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND input_hash IS NULL) AS missing_input_hash,
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND factor_version_id IS NULL) AS missing_factor_version;