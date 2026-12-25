-- 20261211000002_carbon_batches_admin_notes.sql
-- Add admin_notes column to carbon_batches table

ALTER TABLE carbon_batches
ADD COLUMN IF NOT EXISTS admin_notes TEXT;