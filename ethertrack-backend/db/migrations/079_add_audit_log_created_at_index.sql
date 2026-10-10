-- Add index to optimize ghg_audit_log trigger query
-- The trigger queries: SELECT hash FROM ghg_audit_log WHERE scope_id = $1 ORDER BY created_at DESC LIMIT 1
-- Current index is on (scope_id, year) but query orders by created_at DESC

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ghg_audit_log_scope_created_at
ON ghg_audit_log (scope_id, created_at DESC);