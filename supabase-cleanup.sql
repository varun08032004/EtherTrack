-- EtherTrack Database Cleanup Script
-- Run in Supabase SQL Editor to reclaim disk space
-- Preserves all schemas, indexes, triggers, and live data

-- ============================================================================
-- PHASE 1: Compact bloated tables (reclaim ~750 MB from empty heap pages)
-- ============================================================================

-- Reclaim space from emission_calculations (432 MB → ~10 MB, keeps 28 live rows)
VACUUM FULL public.emission_calculations;

-- Reclaim space from ghg_ledger (342 MB → ~5 MB, keeps 1 live row)
VACUUM FULL public.ghg_ledger;

-- ============================================================================
-- PHASE 2: Clear disposable test rows from ingestion/audit/chain tables
-- ============================================================================

-- Disable triggers that may block deletion on ghg_audit_log
-- (Check actual trigger names from your schema; adjust if different)
DO $$
DECLARE
    tg record;
BEGIN
    FOR tg IN
        SELECT trigger_name
        FROM information_schema.triggers
        WHERE event_object_schema = 'public'
          AND event_object_table = 'ghg_audit_log'
    LOOP
        EXECUTE format('ALTER TABLE public.ghg_audit_log DISABLE TRIGGER %I', tg.trigger_name);
    END LOOP;
END $$;

-- Disable triggers that may block deletion on ghg_ledger_chain
DO $$
DECLARE
    tg record;
BEGIN
    FOR tg IN
        SELECT trigger_name
        FROM information_schema.triggers
        WHERE event_object_schema = 'public'
          AND event_object_table = 'ghg_ledger_chain'
    LOOP
        EXECUTE format('ALTER TABLE public.ghg_ledger_chain DISABLE TRIGGER %I', tg.trigger_name);
    END LOOP;
END $$;

-- Disable triggers on file_ingestion_row_results if any exist
DO $$
DECLARE
    tg record;
BEGIN
    FOR tg IN
        SELECT trigger_name
        FROM information_schema.triggers
        WHERE event_object_schema = 'public'
          AND event_object_table = 'file_ingestion_row_results'
    LOOP
        EXECUTE format('ALTER TABLE public.file_ingestion_row_results DISABLE TRIGGER %I', tg.trigger_name);
    END LOOP;
END $$;

-- Delete ALL rows from the three disposable tables (they contain only test data)
TRUNCATE TABLE public.file_ingestion_row_results;
TRUNCATE TABLE public.ghg_audit_log;
TRUNCATE TABLE public.ghg_ledger_chain;

-- Re-enable triggers on ghg_audit_log
DO $$
DECLARE
    tg record;
BEGIN
    FOR tg IN
        SELECT trigger_name
        FROM information_schema.triggers
        WHERE event_object_schema = 'public'
          AND event_object_table = 'ghg_audit_log'
    LOOP
        EXECUTE format('ALTER TABLE public.ghg_audit_log ENABLE TRIGGER %I', tg.trigger_name);
    END LOOP;
END $$;

-- Re-enable triggers on ghg_ledger_chain
DO $$
DECLARE
    tg record;
BEGIN
    FOR tg IN
        SELECT trigger_name
        FROM information_schema.triggers
        WHERE event_object_schema = 'public'
          AND event_object_table = 'ghg_ledger_chain'
    LOOP
        EXECUTE format('ALTER TABLE public.ghg_ledger_chain ENABLE TRIGGER %I', tg.trigger_name);
    END LOOP;
END $$;

-- Re-enable triggers on file_ingestion_row_results
DO $$
DECLARE
    tg record;
BEGIN
    FOR tg IN
        SELECT trigger_name
        FROM information_schema.triggers
        WHERE event_object_schema = 'public'
          AND event_object_table = 'file_ingestion_row_results'
    LOOP
        EXECUTE format('ALTER TABLE public.file_ingestion_row_results ENABLE TRIGGER %I', tg.trigger_name);
    END LOOP;
END $$;

-- ============================================================================
-- PHASE 3: Compact cleaned tables (reclaim space from deleted rows)
-- ============================================================================

VACUUM FULL public.file_ingestion_row_results;
VACUUM FULL public.ghg_audit_log;
VACUUM FULL public.ghg_ledger_chain;

-- ============================================================================
-- PHASE 4: Verification - confirm database under 500 MB
-- ============================================================================

-- Total database size
SELECT pg_size_pretty(pg_database_size(current_database())) AS total_database_size;

-- Per-table breakdown (largest first)
SELECT
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) AS total_size,
    pg_size_pretty(pg_relation_size(schemaname || '.' || tablename)) AS table_size,
    pg_size_pretty(pg_indexes_size(schemaname || '.' || tablename)) AS index_size,
    n_live_tup AS live_rows,
    n_dead_tup AS dead_rows
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC;

-- Confirm target tables are empty (should show 0 live rows)
SELECT 'file_ingestion_row_results' AS table_name, n_live_tup AS live_rows FROM pg_stat_user_tables WHERE relname = 'file_ingestion_row_results'
UNION ALL
SELECT 'ghg_audit_log', n_live_tup FROM pg_stat_user_tables WHERE relname = 'ghg_audit_log'
UNION ALL
SELECT 'ghg_ledger_chain', n_live_tup FROM pg_stat_user_tables WHERE relname = 'ghg_ledger_chain'
UNION ALL
SELECT 'emission_calculations', n_live_tup FROM pg_stat_user_tables WHERE relname = 'emission_calculations'
UNION ALL
SELECT 'ghg_ledger', n_live_tup FROM pg_stat_user_tables WHERE relname = 'ghg_ledger';