-- 20261211000001_retirements_status_column.sql
-- Add status column to retirements table

ALTER TABLE retirements
ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'completed';

-- Update existing rows to have a status
UPDATE retirements SET status = 'completed' WHERE status IS NULL;

-- Add index for status queries
CREATE INDEX IF NOT EXISTS idx_retirements_status ON retirements(status);