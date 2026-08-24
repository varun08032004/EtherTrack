-- 030_facilities_assets_sources.sql
-- Facility, Asset, and Emission Source Registry
-- Operational Boundaries for GHGP Accounting

BEGIN;

-- Facility Types
CREATE TABLE facility_types (
    type_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            VARCHAR(50) UNIQUE NOT NULL,
    name            VARCHAR(100) NOT NULL,
    description     TEXT,
    ghgp_category   VARCHAR(100),  -- Maps to GHGP facility categories
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP DEFAULT NOW(),
    updated_at      TIMESTAMP DEFAULT NOW()
);

INSERT INTO facility_types (code, name, description, ghgp_category) VALUES
('manufacturing_plant', 'Manufacturing Plant', 'Production facility with process emissions', 'Stationary Combustion / Process Emissions'),
('power_plant', 'Power Plant', 'Electricity generation facility', 'Stationary Combustion'),
('office_building', 'Office Building', 'Commercial office space', 'Purchased Electricity / Heating / Cooling'),
('warehouse', 'Warehouse / Distribution Center', 'Storage and logistics facility', 'Purchased Electricity / Mobile Combustion'),
('data_center', 'Data Center', 'IT infrastructure facility', 'Purchased Electricity'),
('retail_outlet', 'Retail Outlet', 'Commercial retail space', 'Purchased Electricity / Heating / Cooling'),
('fleet_depot', 'Fleet Depot', 'Vehicle storage and maintenance', 'Mobile Combustion'),
('mining_site', 'Mining Site', 'Extraction facility', 'Stationary Combustion / Fugitive / Process'),
('agricultural_farm', 'Agricultural Farm', 'Crop/livestock production', 'Agriculture / LULUCF'),
('waste_facility', 'Waste Treatment Facility', 'Landfill, incineration, wastewater', 'Waste'),
('other', 'Other', 'Other facility type', NULL);

-- Facilities (physical locations where emissions occur)
CREATE TABLE facilities (
    facility_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bu_id             UUID NOT NULL REFERENCES business_units(bu_id),
    org_id            UUID NOT NULL REFERENCES organizations(org_id),
    facility_type_id  UUID REFERENCES facility_types(type_id),
    name              VARCHAR(300) NOT NULL,
    code              VARCHAR(50),  -- Short code for reporting
    -- Location
    country           VARCHAR(100) DEFAULT 'INDIA',
    address           TEXT,
    city              VARCHAR(100),
    state             VARCHAR(100),
    postal_code       VARCHAR(20),
    coordinates       JSONB,  -- { lat, lng }
    -- Operational details
    commissioning_date DATE,
    decommissioning_date DATE,
    capacity           JSONB,  -- { metric: value, unit } e.g., { "production_tonnes_per_year": 100000 }
    operating_hours    JSONB,  -- { hours_per_day, days_per_week, weeks_per_year }
    -- GHGP Boundary
    includes_scope_1  BOOLEAN DEFAULT TRUE,
    includes_scope_2  BOOLEAN DEFAULT TRUE,
    includes_scope_3  BOOLEAN DEFAULT FALSE,
    -- Ownership/Control (for consolidation)
    ownership_type    VARCHAR(50),  -- 'owned', 'leased', 'operated', 'joint_venture'
    control_type      VARCHAR(50),  -- 'operational', 'financial', 'equity'
    equity_share_pct  NUMERIC(5,2),
    -- Metadata
    is_active         BOOLEAN DEFAULT TRUE,
    created_by        UUID REFERENCES users(id),
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW()
);

-- Asset Types (equipment, machinery, vehicles, buildings)
CREATE TABLE asset_types (
    type_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            VARCHAR(50) UNIQUE NOT NULL,
    name            VARCHAR(100) NOT NULL,
    description     TEXT,
    ghgp_source_category VARCHAR(100),  -- e.g., 'Stationary Combustion', 'Mobile Combustion', 'Fugitive'
    typical_fuel_types JSONB,  -- ['diesel', 'natural_gas', 'electricity']
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP DEFAULT NOW(),
    updated_at      TIMESTAMP DEFAULT NOW()
);

INSERT INTO asset_types (code, name, description, ghgp_source_category, typical_fuel_types) VALUES
('boiler', 'Boiler', 'Steam/hot water generation', 'Stationary Combustion', '["natural_gas", "diesel", "fuel_oil", "coal", "biomass"]'),
('furnace', 'Furnace', 'High-temperature heating', 'Stationary Combustion', '["natural_gas", "fuel_oil", "coal"]'),
('generator', 'Generator', 'Backup/primary power generation', 'Stationary Combustion', '["diesel", "natural_gas", "biogas"]'),
('chiller', 'Chiller', 'Cooling system', 'Purchased Cooling', '["electricity"]'),
('compressor', 'Compressor', 'Air/gas compression', 'Stationary Combustion / Purchased Electricity', '["electricity", "natural_gas"]'),
('pump', 'Pump', 'Fluid movement', 'Purchased Electricity', '["electricity"]'),
('vehicle_light', 'Light Vehicle', 'Car, van, light truck', 'Mobile Combustion', '["petrol", "diesel", "cng", "electricity"]'),
('vehicle_heavy', 'Heavy Vehicle', 'Truck, bus, heavy equipment', 'Mobile Combustion', '["diesel", "cng", "lng", "electricity"]'),
('refrigeration_unit', 'Refrigeration Unit', 'AC, cold storage, process cooling', 'Fugitive Emissions', '["r410a", "r22", "r32", "r134a", "ammonia"]'),
('process_reactor', 'Process Reactor', 'Chemical/metallurgical process', 'Process Emissions', '[]'),
('building', 'Building', 'Office, warehouse, factory building', 'Purchased Electricity / Heating / Cooling', '["electricity", "natural_gas"]'),
('lighting_system', 'Lighting System', 'Interior/exterior lighting', 'Purchased Electricity', '["electricity"]'),
('hvac_system', 'HVAC System', 'Heating, ventilation, air conditioning', 'Purchased Electricity / Heating / Cooling', '["electricity", "natural_gas"]'),
('other', 'Other', 'Other asset type', NULL, '[]');

-- Assets (equipment, vehicles, buildings, systems)
CREATE TABLE assets (
    asset_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id       UUID NOT NULL REFERENCES facilities(facility_id),
    bu_id             UUID NOT NULL REFERENCES business_units(bu_id),
    org_id            UUID NOT NULL REFERENCES organizations(org_id),
    asset_type_id     UUID REFERENCES asset_types(type_id),
    name              VARCHAR(300) NOT NULL,
    code              VARCHAR(50),  -- Asset tag/ID
    manufacturer      VARCHAR(200),
    model             VARCHAR(200),
    serial_number     VARCHAR(200),
    -- Specifications
    capacity          JSONB,  -- { metric: value, unit } e.g., { "thermal_mw": 10, "electrical_mw": 8 }
    fuel_type         VARCHAR(50),  -- Primary fuel
    fuel_types        JSONB,  -- All fuels used
    efficiency_pct    NUMERIC(5,2),  -- Thermal/electrical efficiency
    installation_date DATE,
    decommissioning_date DATE,
    -- Maintenance
    last_maintenance_date DATE,
    next_maintenance_date DATE,
    maintenance_interval_days INTEGER,
    -- GHGP Boundary
    includes_scope_1  BOOLEAN DEFAULT TRUE,
    includes_scope_2  BOOLEAN DEFAULT TRUE,
    includes_scope_3  BOOLEAN DEFAULT FALSE,
    -- Ownership
    ownership_type    VARCHAR(50),  -- 'owned', 'leased', 'rented'
    -- Metadata
    is_active         BOOLEAN DEFAULT TRUE,
    created_by        UUID REFERENCES users(id),
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW()
);

-- Emission Sources (specific points of emission within assets/facilities)
-- This is the most granular level for GHGP accounting
CREATE TABLE emission_sources (
    source_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id          UUID REFERENCES assets(asset_id),  -- Nullable for facility-level sources
    facility_id       UUID NOT NULL REFERENCES facilities(facility_id),
    bu_id             UUID NOT NULL REFERENCES business_units(bu_id),
    org_id            UUID NOT NULL REFERENCES organizations(org_id),
    name              VARCHAR(300) NOT NULL,
    code              VARCHAR(50),  -- Source tag
    -- GHGP Classification
    ghgp_scope        INTEGER NOT NULL CHECK (ghgp_scope IN (1, 2, 3)),
    ghgp_category     VARCHAR(100) NOT NULL,  -- e.g., 'Stationary Combustion', 'Mobile Combustion', 'Fugitive', 'Process'
    ghgp_subcategory  VARCHAR(100),  -- e.g., 'Boiler', 'Vehicle Fleet', 'Refrigerant', 'Cement Kiln'
    -- Activity Data Mapping
    activity_category_code VARCHAR(50),  -- Links to activity_categories.category_code
    methodology_template_code VARCHAR(50),  -- Links to methodology_templates.template_code
    -- Default Emission Factor (can be overridden per calculation)
    default_factor_id UUID REFERENCES emission_factors(factor_id),
    -- Source Characteristics
    description       TEXT,
    fuel_type         VARCHAR(50),
    fuel_types        JSONB,
    capacity          JSONB,  -- { metric: value, unit }
    operating_schedule JSONB,  -- { hours_per_day, days_per_week, weeks_per_year, seasonal_adjustments }
    -- Location within facility
    location_description TEXT,
    coordinates       JSONB,  -- { lat, lng } relative to facility
    -- Monitoring
    is_metered        BOOLEAN DEFAULT FALSE,
    meter_id          VARCHAR(100),
    meter_type        VARCHAR(50),  -- 'continuous', 'periodic', 'manual'
    measurement_frequency VARCHAR(50),  -- 'continuous', 'hourly', 'daily', 'monthly'
    -- Data Quality (default for this source)
    default_quality_tier VARCHAR(20) DEFAULT 'ESTIMATED',  -- 'MEASURED', 'ESTIMATED', 'DERIVED', 'ASSUMED'
    uncertainty_pct   NUMERIC(5,2),
    -- Status
    is_active         BOOLEAN DEFAULT TRUE,
    commissioned_date DATE,
    decommissioned_date DATE,
    -- Metadata
    created_by        UUID REFERENCES users(id),
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW()
);

-- Source-Activity Mapping (which activities apply to which sources)
CREATE TABLE source_activity_mapping (
    mapping_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id         UUID NOT NULL REFERENCES emission_sources(source_id),
    activity_category_code VARCHAR(50) NOT NULL,  -- From activity_categories
    methodology_template_code VARCHAR(50) NOT NULL,  -- From methodology_templates
    is_primary        BOOLEAN DEFAULT TRUE,  -- Primary activity for this source
    default_factor_id UUID REFERENCES emission_factors(factor_id),
    -- Override factors for this source
    factor_override   JSONB,  -- { factor_id, reason, valid_from, valid_to }
    created_at        TIMESTAMP DEFAULT NOW(),
    updated_at        TIMESTAMP DEFAULT NOW(),
    UNIQUE (source_id, activity_category_code, methodology_template_code)
);

-- Indexes
CREATE INDEX idx_facilities_bu ON facilities(bu_id);
CREATE INDEX idx_facilities_org ON facilities(org_id);
CREATE INDEX idx_facilities_active ON facilities(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_facilities_type ON facilities(facility_type_id);
CREATE INDEX idx_assets_facility ON assets(facility_id);
CREATE INDEX idx_assets_bu ON assets(bu_id);
CREATE INDEX idx_assets_active ON assets(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_assets_type ON assets(asset_type_id);
CREATE INDEX idx_emission_sources_facility ON emission_sources(facility_id);
CREATE INDEX idx_emission_sources_asset ON emission_sources(asset_id);
CREATE INDEX idx_emission_sources_bu ON emission_sources(bu_id);
CREATE INDEX idx_emission_sources_org ON emission_sources(org_id);
CREATE INDEX idx_emission_sources_scope ON emission_sources(ghgp_scope);
CREATE INDEX idx_emission_sources_category ON emission_sources(ghgp_category);
CREATE INDEX idx_emission_sources_active ON emission_sources(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_source_activity_mapping_source ON source_activity_mapping(source_id);
CREATE INDEX idx_source_activity_mapping_activity ON source_activity_mapping(activity_category_code);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_facilities_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_facilities_updated_at
BEFORE UPDATE ON facilities
FOR EACH ROW EXECUTE FUNCTION update_facilities_updated_at();

CREATE OR REPLACE FUNCTION update_assets_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_assets_updated_at
BEFORE UPDATE ON assets
FOR EACH ROW EXECUTE FUNCTION update_assets_updated_at();

CREATE OR REPLACE FUNCTION update_emission_sources_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_emission_sources_updated_at
BEFORE UPDATE ON emission_sources
FOR EACH ROW EXECUTE FUNCTION update_emission_sources_updated_at();

CREATE OR REPLACE FUNCTION update_source_activity_mapping_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_source_activity_mapping_updated_at
BEFORE UPDATE ON source_activity_mapping
FOR EACH ROW EXECUTE FUNCTION update_source_activity_mapping_updated_at();

COMMIT;