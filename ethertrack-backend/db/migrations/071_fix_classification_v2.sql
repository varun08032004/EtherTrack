-- 071_fix_classification_v2.sql
-- Fix classification to use factor_id for comparison (since factor_version_id in ledger is set to factor_id)

-- ─────────────────────────────────────────────────────────────────────────────
-- RE-CLASSIFY ALL ENTRIES USING factor_id
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE ghg_ledger
SET classification = CASE
    WHEN state = 'POSTED' 
         AND EXISTS (
             SELECT 1 FROM emission_calculations ec
             WHERE ec.calculation_id = ghg_ledger.calculation_id
               AND ec.status = 'SUCCESS'
         )
         AND co2e = (SELECT ec.co2e FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND factor_id = (SELECT ec.factor_version_id FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND calculation_hash = (SELECT ec.calculation_hash FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND organization_id = (SELECT ec.org_id FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
    THEN 'AUTHORITATIVE'::ghg_ledger_classification
    WHEN state = 'REVERSED'
    THEN 'REVERSED'::ghg_ledger_classification
    WHEN state = 'SUPERSEDED'
    THEN 'SUPERSEDED'::ghg_ledger_classification
    ELSE 'INVALID_HISTORICAL'::ghg_ledger_classification
END
WHERE classification IS NULL OR classification IN ('NON_AUTHORITATIVE', 'INVALID_HISTORICAL');

-- ─────────────────────────────────────────────────────────────────────────────
-- UPDATE AUTO-CLASSIFICATION TRIGGER TO USE factor_id
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION classify_ghg_ledger_entry()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Classify new entries based on calculation validity
        -- Use factor_id from ledger matching factor_version_id from calculations
        IF EXISTS (
            SELECT 1 FROM emission_calculations ec
            WHERE ec.calculation_id = NEW.calculation_id
              AND ec.status = 'SUCCESS'
              AND ec.co2e = NEW.co2e
              AND ec.factor_version_id = NEW.factor_id
              AND ec.calculation_hash = NEW.calculation_hash
              AND ec.org_id = NEW.organization_id
        ) THEN
            NEW.classification := 'AUTHORITATIVE';
        ELSIF NEW.state IN ('REVERSED', 'SUPERSEDED') THEN
            NEW.classification := NEW.state::ghg_ledger_classification;
        ELSE
            NEW.classification := 'INVALID_HISTORICAL';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_classify_ghg_ledger ON ghg_ledger;
CREATE TRIGGER trg_classify_ghg_ledger
    BEFORE INSERT ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION classify_ghg_ledger_entry();

COMMIT;