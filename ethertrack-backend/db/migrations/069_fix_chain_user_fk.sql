-- 069_fix_chain_user_fk.sql
-- Fix ghg_ledger_chain foreign key to reference public.users instead of auth.users

-- ─────────────────────────────────────────────────────────────────────────────
-- FIX GHG LEDGER CHAIN USER FK
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE ghg_ledger_chain DROP CONSTRAINT IF EXISTS ghg_ledger_chain_user_id_fkey;

ALTER TABLE ghg_ledger_chain 
    ADD CONSTRAINT ghg_ledger_chain_user_id_fkey 
    FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- Also fix ghg_audit_log if it has similar issue
ALTER TABLE ghg_audit_log DROP CONSTRAINT IF EXISTS ghg_audit_log_user_id_fkey;

-- Check if constraint exists first
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'ghg_audit_log_user_id_fkey'
    ) THEN
        ALTER TABLE ghg_audit_log DROP CONSTRAINT ghg_audit_log_user_id_fkey;
    END IF;
END $$;

-- ghg_audit_log doesn't have a user_id_fkey constraint by default, but let's check
-- If it references auth.users, we need to fix it
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
        WHERE tc.table_name = 'ghg_audit_log' 
        AND tc.constraint_type = 'FOREIGN KEY'
        AND kcu.column_name = 'user_id'
        AND ccu.table_name = 'users'
        AND ccu.table_schema = 'auth'
    ) THEN
        ALTER TABLE ghg_audit_log DROP CONSTRAINT IF EXISTS ghg_audit_log_user_id_fkey;
        ALTER TABLE ghg_audit_log ADD CONSTRAINT ghg_audit_log_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
    END IF;
END $$;

COMMIT;