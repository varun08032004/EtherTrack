-- Migration: File Ingestion Jobs and Row Results Tables
-- Provides persistence for CSV/Excel file ingestion with row-level tracking

CREATE TABLE IF NOT EXISTS file_ingestion_jobs (
    job_id VARCHAR(64) PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
    file_name VARCHAR(512) NOT NULL,
    file_hash VARCHAR(64) NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    source_type VARCHAR(16) NOT NULL CHECK (source_type IN ('CSV', 'EXCEL')),
    status VARCHAR(32) NOT NULL CHECK (status IN ('UPLOADING', 'PARSING', 'SHEET_DISCOVERY', 'COLUMN_MAPPING', 'VALIDATING', 'INGESTING', 'COMPLETED', 'PARTIAL_SUCCESS', 'FAILED')),
    total_rows INTEGER NOT NULL DEFAULT 0,
    successful_rows INTEGER NOT NULL DEFAULT 0,
    failed_rows INTEGER NOT NULL DEFAULT 0,
    warning_rows INTEGER NOT NULL DEFAULT 0,
    review_required_rows INTEGER NOT NULL DEFAULT 0,
    rejected_rows INTEGER NOT NULL DEFAULT 0,
    sheets JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_file_ingestion_jobs_org_id ON file_ingestion_jobs(organization_id);
CREATE INDEX IF NOT EXISTS idx_file_ingestion_jobs_file_hash ON file_ingestion_jobs(file_hash);
CREATE INDEX IF NOT EXISTS idx_file_ingestion_jobs_status ON file_ingestion_jobs(status);
CREATE INDEX IF NOT EXISTS idx_file_ingestion_jobs_created_at ON file_ingestion_jobs(created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_file_ingestion_jobs_file_hash_org ON file_ingestion_jobs(file_hash, organization_id);

CREATE TABLE IF NOT EXISTS file_ingestion_row_results (
    row_id VARCHAR(128) PRIMARY KEY,
    job_id VARCHAR(64) NOT NULL REFERENCES file_ingestion_jobs(job_id) ON DELETE CASCADE,
    row_number INTEGER NOT NULL,
    sheet_name VARCHAR(256) NOT NULL,
    source_file_hash VARCHAR(64) NOT NULL,
    ingestion_source VARCHAR(16) NOT NULL CHECK (ingestion_source IN ('CSV', 'EXCEL')),
    original_raw_row JSONB NOT NULL DEFAULT '{}'::jsonb,
    parsed_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    normalized_activity JSONB,
    calculation_id VARCHAR(64),
    status VARCHAR(32) NOT NULL CHECK (status IN ('PARSED', 'VALIDATED', 'REVIEW_REQUIRED', 'REJECTED', 'CALCULATED', 'FAILED')),
    errors JSONB NOT NULL DEFAULT '[]'::jsonb,
    warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
    review_reasons JSONB DEFAULT '[]'::jsonb,
    provenance JSONB DEFAULT '{}'::jsonb,
    timestamps JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_file_ingestion_row_results_job_id ON file_ingestion_row_results(job_id);
CREATE INDEX IF NOT EXISTS idx_file_ingestion_row_results_status ON file_ingestion_row_results(status);
CREATE INDEX IF NOT EXISTS idx_file_ingestion_row_results_sheet ON file_ingestion_row_results(sheet_name);
CREATE INDEX IF NOT EXISTS idx_file_ingestion_row_results_row_number ON file_ingestion_row_results(row_number);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_file_ingestion_jobs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_file_ingestion_jobs_updated_at ON file_ingestion_jobs;
CREATE TRIGGER trigger_update_file_ingestion_jobs_updated_at
    BEFORE UPDATE ON file_ingestion_jobs
    FOR EACH ROW EXECUTE FUNCTION update_file_ingestion_jobs_updated_at();

CREATE OR REPLACE FUNCTION update_file_ingestion_row_results_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_file_ingestion_row_results_updated_at ON file_ingestion_row_results;
CREATE TRIGGER trigger_update_file_ingestion_row_results_updated_at
    BEFORE UPDATE ON file_ingestion_row_results
    FOR EACH ROW EXECUTE FUNCTION update_file_ingestion_row_results_updated_at();

