-- 014b_emission_activities.sql
-- Create emission_activities table for MRV workflow

CREATE TABLE IF NOT EXISTS emission_activities (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    org_id                UUID REFERENCES organisations(id),
    facility_id           UUID,
    asset_id              UUID,
    emission_source_id    UUID,
    bu_id                 UUID,
    
    -- Activity Details
    activity_name         VARCHAR(300) NOT NULL,
    activity_category     VARCHAR(100),
    activity_type         VARCHAR(100),
    
    -- Period
    period_start          DATE NOT NULL,
    period_end            DATE NOT NULL,
    
    -- Quantities
    quantity              NUMERIC(20, 6),
    unit                  VARCHAR(50),
    
    -- Emission Factors
    factor_version_id     UUID,
    methodology_version_id UUID,
    period_id             UUID,
    
    -- Results
    co2_tonnes            NUMERIC(15,6) DEFAULT 0,
    ch4_tonnes            NUMERIC(15,6) DEFAULT 0,
    n2o_tonnes            NUMERIC(15,6) DEFAULT 0,
    other_ghg_tonnes      NUMERIC(15,6) DEFAULT 0,
    biogenic_co2_tonnes   NUMERIC(15,6) DEFAULT 0,
    avoided_emissions_tonnes NUMERIC(15,6) DEFAULT 0,
    ghg_breakdown         JSONB,
    co2e_tonnes           NUMERIC(15,6),
    
    -- Quality
    quality_tier          VARCHAR(20) DEFAULT 'ESTIMATED' CHECK (quality_tier IN ('MEASURED', 'ESTIMATED', 'DERIVED', 'ASSUMED')),
    uncertainty_pct       NUMERIC(5,2),
    normalized_quantity   NUMERIC(20,6),
    normalized_unit       VARCHAR(50),
    unit_conversion_applied JSONB,
    
    -- Allocation
    allocation_method     VARCHAR(50),
    allocation_factor     NUMERIC(10,6),
    allocation_basis      VARCHAR(100),
    
    -- Verification
    verification_status   VARCHAR(50) DEFAULT 'unverified',
    verified_by           UUID REFERENCES users(id),
    verified_at           TIMESTAMP,
    verification_findings JSONB,
    overall_conclusion    VARCHAR(50),
    
    -- Evidence & Sources
    evidence_id           UUID,
    source_id             UUID,
    source_type           VARCHAR(50),
    
    -- Metadata
    created_by            UUID REFERENCES users(id),
    created_at            TIMESTAMP DEFAULT NOW(),
    updated_at            TIMESTAMP DEFAULT NOW(),
    
    CONSTRAINT chk_dates CHECK (period_end >= period_start)
);

CREATE INDEX IF NOT EXISTS idx_emission_activities_user ON emission_activities(user_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_org ON emission_activities(org_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_facility ON emission_activities(facility_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_asset ON emission_activities(asset_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_source ON emission_activities(emission_source_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_bu ON emission_activities(bu_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_quality_tier ON emission_activities(quality_tier);
CREATE INDEX IF NOT EXISTS idx_emission_activities_evidence ON emission_activities(evidence_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_source ON emission_activities(source_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_methodology_version ON emission_activities(methodology_version_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_factor_version ON emission_activities(factor_version_id);
CREATE INDEX IF NOT EXISTS idx_emission_activities_period ON emission_activities(period_id);