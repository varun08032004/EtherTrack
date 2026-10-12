-- 076_fix_chain_user_fk.sql
-- Fix ghg_ledger_chain trigger to use valid user ID from organization

-- ─────────────────────────────────────────────────────────────────────────────
-- FIX GHG LEDGER CHAIN TRIGGER - Use valid user from organization
-- ─────────────────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_ghg_ledger_chain ON ghg_ledger;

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
        
        -- Get user_id from posted_by or find a user in the organization
        v_user_id := NEW.posted_by;
        IF v_user_id IS NULL THEN
            SELECT u.id INTO v_user_id 
            FROM users u 
            JOIN entity_users eu ON eu.owner_id = u.id 
            WHERE eu.entity_id = NEW.organization_id::TEXT 
            AND eu.status = 'ACTIVE'
            LIMIT 1;
        END IF;
        
        -- If still no user, use the first active user as fallback
        IF v_user_id IS NULL THEN
            SELECT id INTO v_user_id FROM users WHERE is_active = TRUE LIMIT 1;
        END IF;
        
        -- Compute hash (using pgcrypto sha256 function)
        v_hash := encode(
            sha256(
                (NEW.ledger_id::TEXT || NEW.calculation_id::TEXT || NEW.organization_id::TEXT || 
                NEW.co2e::TEXT || NEW.state || COALESCE(v_prev_hash, ''))::bytea
            ),
            'hex'
        );
        
        -- Round co2e_delta to avoid numeric overflow (precision 14, scale 4)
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
            round(NEW.co2e::numeric, 4),
            COALESCE(NEW.posted_by::TEXT, 'system'),
            v_hash,
            v_prev_hash
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_ghg_ledger_chain
    AFTER INSERT ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION create_ghg_ledger_chain_entry();

COMMIT;