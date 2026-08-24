-- 032_activity_data_enhancements.sql
-- Activity Data Model Enhancements
-- Quality tiers, evidence linkage, FKs to emission_activities, data quality

BEGIN;

-- Data Quality Tiers (ADR-006)
CREATE TABLE data_quality_tiers (
    tier_code       VARCHAR(20) PRIMARY KEY,  -- 'MEASURED', 'ESTIMATED', 'DERIVED', 'ASSUMED'
    name            VARCHAR(50) NOT NULL,
    description     TEXT,
    typical_uncertainty_pct NUMERIC(5,2),  -- Default uncertainty for this tier
    ghgp_equivalent VARCHAR(100),  -- Maps to GHGP data quality descriptors
    sort_order      INTEGER DEFAULT 0,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP DEFAULT NOW()
);

INSERT INTO data_quality_tiers (tier_code, name, description, typical_uncertainty_pct, ghgp_equivalent, sort_order) VALUES
('MEASURED', 'Measured', 'Direct measurement from meters, sensors, calibrated instruments', 2.0, 'Direct measurement', 1),
('ESTIMATED', 'Estimated', 'Calculated from measured proxies, engineering calculations', 15.0, 'Engineering calculation', 2),
('DERIVED', 'Derived', 'Calculated from other estimated/derived data', 30.0, 'Derived data', 3),
('ASSUMED', 'Assumed', 'Default factors, industry averages, proxy data', 50.0, 'Assumed/Proxy data', 4);

-- Evidence Types (for emission_evidence table enhancement)
CREATE TABLE evidence_types (
    type_code       VARCHAR(50) PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    description     TEXT,
    requires_verification BOOLEAN DEFAULT TRUE,
    retention_years INTEGER DEFAULT 7,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP DEFAULT NOW()
);

INSERT INTO evidence_types (type_code, name, description, requires_verification, retention_years) VALUES
('UTILITY_BILL', 'Utility Bill', 'Electricity, gas, water utility bills', TRUE, 7),
('FUEL_RECEIPT', 'Fuel Receipt', 'Fuel purchase receipts, delivery notes', TRUE, 7),
('METER_READING', 'Meter Reading', 'Manual or automated meter readings', TRUE, 7),
('CALIBRATION_CERT', 'Calibration Certificate', 'Instrument calibration certificates', TRUE, 10),
('INVOICE', 'Invoice', 'Purchase invoices for materials, services', TRUE, 7),
('CONTRACT', 'Contract', 'PPA, REC, lease, service contracts', TRUE, 10),
('CERTIFICATE', 'Certificate', 'REC, carbon credit, renewable certificates', TRUE, 10),
('MANIFEST', 'Waste Manifest', 'Waste disposal/transfer manifests', TRUE, 7),
('TRAVEL_ITINERARY', 'Travel Itinerary', 'Flight, train, hotel bookings', TRUE, 7),
('EMPLOYEE_SURVEY', 'Employee Survey', 'Commuting, WFH survey data', FALSE, 5),
('SUPPLIER_DATA', 'Supplier Data', 'Supplier emissions reports, PCF', TRUE, 7),
('ERP_EXTRACT', 'ERP Data Extract', 'SAP, Tally, Zoho, Oracle exports', FALSE, 7),
('PHOTO', 'Photographic Evidence', 'Site photos, equipment nameplates', FALSE, 7),
('OTHER', 'Other', 'Other evidence types', FALSE, 7);

-- Enhance emission_activities table (add columns if not exists)
-- Note: This assumes emission_activities exists in the database but not in migrations
-- We add the new columns needed for the enhanced model

-- First, let's check and add missing columns to emission_activities
DO $$
BEGIN
    -- Quality tier (ADR-006)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'quality_tier') THEN
        ALTER TABLE emission_activities ADD COLUMN quality_tier VARCHAR(20) DEFAULT 'ESTIMATED';
        ALTER TABLE emission_activities ADD CONSTRAINT chk_quality_tier CHECK (quality_tier IN ('MEASURED', 'ESTIMATED', 'DERIVED', 'ASSUMED'));
    END IF;
    
    -- Evidence linkage (ADR-005)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'evidence_id') THEN
        ALTER TABLE emission_activities ADD COLUMN evidence_id UUID;
    END IF;
    
    -- Source linkage
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'source_id') THEN
        ALTER TABLE emission_activities ADD COLUMN source_id UUID;
    END IF;
    
    -- Facility/Asset linkage
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'facility_id') THEN
        ALTER TABLE emission_activities ADD COLUMN facility_id UUID;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'asset_id') THEN
        ALTER TABLE emission_activities ADD COLUMN asset_id UUID;
    END IF;
    
    -- Emission source linkage
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'emission_source_id') THEN
        ALTER TABLE emission_activities ADD COLUMN emission_source_id UUID;
    END IF;
    
    -- Business unit linkage
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'bu_id') THEN
        ALTER TABLE emission_activities ADD COLUMN bu_id UUID;
    END IF;
    
    -- Organization linkage (should already exist as org_id)
    -- org_id already exists
    
    -- Methodology version tracking
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'methodology_version_id') THEN
        ALTER TABLE emission_activities ADD COLUMN methodology_version_id UUID;
    END IF;
    
    -- Calculation engine version
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'calculation_engine_version') THEN
        ALTER TABLE emission_activities ADD COLUMN calculation_engine_version VARCHAR(50);
    END IF;
    
    -- Factor version used (for historical reproducibility)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'factor_version_id') THEN
        ALTER TABLE emission_activities ADD COLUMN factor_version_id UUID;
    END IF;
    
    -- Reporting period linkage
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'period_id') THEN
        ALTER TABLE emission_activities ADD COLUMN period_id UUID;
    END IF;
    
    -- Normalized quantity/unit (for unit conversion tracking)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'normalized_quantity') THEN
        ALTER TABLE emission_activities ADD COLUMN normalized_quantity NUMERIC(20,6);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'normalized_unit') THEN
        ALTER TABLE emission_activities ADD COLUMN normalized_unit VARCHAR(50);
    END IF;
    
    -- Unit conversion tracking
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'unit_conversion_applied') THEN
        ALTER TABLE emission_activities ADD COLUMN unit_conversion_applied JSONB;
    END IF;
    
    -- Uncertainty tracking
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'uncertainty_pct') THEN
        ALTER TABLE emission_activities ADD COLUMN uncertainty_pct NUMERIC(5,2);
    END IF;
    
    -- Gas breakdown (for non-CO2 GHGs)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'co2_tonnes') THEN
        ALTER TABLE emission_activities ADD COLUMN co2_tonnes NUMERIC(15,6);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'ch4_tonnes') THEN
        ALTER TABLE emission_activities ADD COLUMN ch4_tonnes NUMERIC(15,6);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'n2o_tonnes') THEN
        ALTER TABLE emission_activities ADD COLUMN n2o_tonnes NUMERIC(15,6);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'other_ghg_tonnes') THEN
        ALTER TABLE emission_activities ADD COLUMN other_ghg_tonnes NUMERIC(15,6);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'ghg_breakdown') THEN
        ALTER TABLE emission_activities ADD COLUMN ghg_breakdown JSONB;  -- { gas: tonnes, gwp, co2e }
    END IF;
    
    -- Allocation info (for shared sources)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'allocation_method') THEN
        ALTER TABLE emission_activities ADD COLUMN allocation_method VARCHAR(50);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'allocation_factor') THEN
        ALTER TABLE emission_activities ADD COLUMN allocation_factor NUMERIC(10,6);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'allocation_basis') THEN
        ALTER TABLE emission_activities ADD COLUMN allocation_basis VARCHAR(100);
    END IF;
    
    -- Verification status
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'verification_status') THEN
        ALTER TABLE emission_activities ADD COLUMN verification_status VARCHAR(50) DEFAULT 'unverified';
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'verified_by') THEN
        ALTER TABLE emission_activities ADD COLUMN verified_by UUID;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'verified_at') THEN
        ALTER TABLE emission_activities ADD COLUMN verified_at TIMESTAMP;
    END IF;
    
    -- Biogenic CO2 tracking
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'biogenic_co2_tonnes') THEN
        ALTER TABLE emission_activities ADD COLUMN biogenic_co2_tonnes NUMERIC(15,6) DEFAULT 0;
    END IF;
    
    -- Avoided emissions (for renewable energy, etc.)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_activities' AND column_name = 'avoided_emissions_tonnes') THEN
        ALTER TABLE emission_activities ADD COLUMN avoided_emissions_tonnes NUMERIC(15,6) DEFAULT 0;
    END IF;
END $$;

-- Add foreign key constraints (if target tables exist)
DO $$
BEGIN
    -- Evidence FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_evidence') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_evidence') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_evidence 
            FOREIGN KEY (evidence_id) REFERENCES emission_evidence(evidence_id);
        END IF;
    END IF;
    
    -- Facility FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'facilities') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_facility') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_facility 
            FOREIGN KEY (facility_id) REFERENCES facilities(facility_id);
        END IF;
    END IF;
    
    -- Asset FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'assets') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_asset') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_asset 
            FOREIGN KEY (asset_id) REFERENCES assets(asset_id);
        END IF;
    END IF;
    
    -- Emission source FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_sources') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_source') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_source 
            FOREIGN KEY (emission_source_id) REFERENCES emission_sources(source_id);
        END IF;
    END IF;
    
    -- Business unit FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'business_units') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_bu') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_bu 
            FOREIGN KEY (bu_id) REFERENCES business_units(bu_id);
        END IF;
    END IF;
    
    -- Quality tier FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'data_quality_tiers') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_quality_tier') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_quality_tier 
            FOREIGN KEY (quality_tier) REFERENCES data_quality_tiers(tier_code);
        END IF;
    END IF;
    
    -- Methodology version FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'methodology_versions') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_methodology_version') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_methodology_version 
            FOREIGN KEY (methodology_version_id) REFERENCES methodology_versions(version_id);
        END IF;
    END IF;
    
    -- Factor version FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_factor_versions') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_factor_version') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_factor_version 
            FOREIGN KEY (factor_version_id) REFERENCES emission_factor_versions(version_id);
        END IF;
    END IF;
    
    -- Reporting period FK
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'reporting_periods') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_activities' AND constraint_name = 'fk_emission_activities_period') THEN
            ALTER TABLE emission_activities 
            ADD CONSTRAINT fk_emission_activities_period 
            FOREIGN KEY (period_id) REFERENCES reporting_periods(period_id);
        END IF;
    END IF;
END $$;

-- Enhanced emission_evidence table (add missing columns from ADR-005)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_evidence') THEN
        -- Evidence type
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'evidence_type_code') THEN
            ALTER TABLE emission_evidence ADD COLUMN evidence_type_code VARCHAR(50);
        END IF;
        
        -- Activity linkage (make NOT NULL for non-MRV evidence)
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'activity_id') THEN
            ALTER TABLE emission_evidence ADD COLUMN activity_id UUID;
        END IF;
        
        -- Extraction method
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'extraction_method') THEN
            ALTER TABLE emission_evidence ADD COLUMN extraction_method VARCHAR(50);
        END IF;
        
        -- Confidence score
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'confidence_score') THEN
            ALTER TABLE emission_evidence ADD COLUMN confidence_score NUMERIC(5,2);
        END IF;
        
        -- Verification fields
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'verified_by') THEN
            ALTER TABLE emission_evidence ADD COLUMN verified_by UUID;
        END IF;
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'verified_at') THEN
            ALTER TABLE emission_evidence ADD COLUMN verified_at TIMESTAMP;
        END IF;
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'verification_notes') THEN
            ALTER TABLE emission_evidence ADD COLUMN verification_notes TEXT;
        END IF;
        
        -- AI extraction fields
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'ai_extracted_data') THEN
            ALTER TABLE emission_evidence ADD COLUMN ai_extracted_data JSONB;
        END IF;
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'extraction_confidence') THEN
            ALTER TABLE emission_evidence ADD COLUMN extraction_confidence NUMERIC(5,2);
        END IF;
        
        -- Retention
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'retention_until') THEN
            ALTER TABLE emission_evidence ADD COLUMN retention_until DATE;
        END IF;
        
        -- Hash for integrity
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_evidence' AND column_name = 'file_hash_sha256') THEN
            ALTER TABLE emission_evidence ADD COLUMN file_hash_sha256 VARCHAR(64);
        END IF;
        
        -- FK to evidence_types
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_evidence' AND constraint_name = 'fk_emission_evidence_type') THEN
            ALTER TABLE emission_evidence 
            ADD CONSTRAINT fk_emission_evidence_type 
            FOREIGN KEY (evidence_type_code) REFERENCES evidence_types(type_code);
        END IF;
        
        -- FK to activity (for non-MRV evidence)
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE table_name = 'emission_evidence' AND constraint_name = 'fk_emission_evidence_activity') THEN
            ALTER TABLE emission_evidence 
            ADD CONSTRAINT fk_emission_evidence_activity 
            FOREIGN KEY (activity_id) REFERENCES emission_activities(id);
        END IF;
    END IF;
END $$;

-- Emission Calculations Enhancement (add missing columns for full provenance)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_calculations') THEN
        -- Factor version tracking
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'factor_version_id') THEN
            ALTER TABLE emission_calculations ADD COLUMN factor_version_id UUID;
        END IF;
        
        -- Methodology version tracking
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'methodology_version_id') THEN
            ALTER TABLE emission_calculations ADD COLUMN methodology_version_id UUID;
        END IF;
        
        -- Calculation engine version
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'engine_version') THEN
            ALTER TABLE emission_calculations ADD COLUMN engine_version VARCHAR(50);
        END IF.
        
        -- Unit conversion tracking
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'unit_conversion_applied') THEN
            ALTER TABLE emission_calculations ADD COLUMN unit_conversion_applied JSONB;
        END IF.
        
        -- Normalized values
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'normalized_quantity') THEN
            ALTER TABLE emission_calculations ADD COLUMN normalized_quantity NUMERIC(20,6);
        END IF.
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'normalized_unit') THEN
            ALTER TABLE emission_calculations ADD COLUMN normalized_unit VARCHAR(50);
        END IF.
        
        -- Uncertainty
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'uncertainty_pct') THEN
            ALTER TABLE emission_calculations ADD COLUMN uncertainty_pct NUMERIC(5,2);
        END IF.
        
        -- Gas breakdown
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'ghg_breakdown') THEN
            ALTER TABLE emission_calculations ADD COLUMN ghg_breakdown JSONB;
        END IF.
        
        -- Allocation
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'allocation_method') THEN
            ALTER TABLE emission_calculations ADD COLUMN allocation_method VARCHAR(50);
        END IF.
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'allocation_factor') THEN
            ALTER TABLE emission_calculations ADD COLUMN allocation_factor NUMERIC(10,6);
        END IF.
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'allocation_basis') THEN
            ALTER TABLE emission_calculations ADD COLUMN allocation_basis VARCHAR(100);
        END IF.
        
        -- Verification
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'verification_status') THEN
            ALTER TABLE emission_calculations ADD COLUMN verification_status VARCHAR(50) DEFAULT 'unverified';
        END IF.
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'verified_by') THEN
            ALTER TABLE emission_calculations ADD COLUMN verified_by UUID;
        END IF.
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'emission_calculations' AND column_name = 'verified_at') THEN
            ALTER TABLE emission_calculations ADD COLUMN verified_at TIMESTAMP;
        END IF.
    END IF;
END $$;

-- Indexes for new columns
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_activities') THEN
        CREATE INDEX IF NOT EXISTS idx_emission_activities_quality_tier ON emission_activities(quality_tier);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_evidence ON emission_activities(evidence_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_source ON emission_activities(source_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_facility ON emission_activities(facility_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_asset ON emission_activities(asset_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_emission_source ON emission_activities(emission_source_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_bu ON emission_activities(bu_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_methodology_version ON emission_activities(methodology_version_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_factor_version ON emission_activities(factor_version_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_period ON emission_activities(period_id);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_verification_status ON emission_activities(verification_status);
        CREATE INDEX IF NOT EXISTS idx_emission_activities_engine_version ON emission_activities(calculation_engine_version);
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_evidence') THEN
        CREATE INDEX IF NOT EXISTS idx_emission_evidence_type ON emission_evidence(evidence_type_code);
        CREATE INDEX IF NOT EXISTS idx_emission_evidence_activity ON emission_evidence(activity_id);
        CREATE INDEX IF NOT EXISTS idx_emission_evidence_verified ON emission_evidence(verified_by) WHERE verified_by IS NOT NULL;
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'emission_calculations') THEN
        CREATE INDEX IF NOT EXISTS idx_emission_calculations_factor_version ON emission_calculations(factor_version_id);
        CREATE INDEX IF NOT EXISTS idx_emission_calculations_methodology_version ON emission_calculations(methodology_version_id);
        CREATE INDEX IF NOT EXISTS idx_emission_calculations_engine_version ON emission_calculations(engine_version);
    END IF;
END $$;

COMMIT;