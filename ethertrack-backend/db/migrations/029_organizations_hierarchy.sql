-- 029_organizations_hierarchy.sql
-- Organizational Hierarchy for GHGP Consolidation
-- Supports equity share, financial control, operational control approaches

BEGIN;

-- Consolidation Approaches (GHGP-defined)
CREATE TABLE IF NOT EXISTS consolidation_approaches (
    approach_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            VARCHAR(50) UNIQUE NOT NULL,  -- 'equity_share', 'financial_control', 'operational_control'
    name            VARCHAR(100) NOT NULL,
    description     TEXT,
    ghgp_reference  VARCHAR(200),  -- Section/chapter in GHG Protocol
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP DEFAULT NOW(),
    updated_at      TIMESTAMP DEFAULT NOW()
);

-- Seed standard consolidation approaches
INSERT INTO consolidation_approaches (code, name, description, ghgp_reference) VALUES
('equity_share', 'Equity Share', 'Consolidate emissions based on equity ownership percentage', 'GHG Protocol Corporate Standard, Chapter 3'),
('financial_control', 'Financial Control', 'Consolidate emissions from operations over which the organization has financial control', 'GHG Protocol Corporate Standard, Chapter 3'),
('operational_control', 'Operational Control', 'Consolidate emissions from operations over which the organization has operational control', 'GHG Protocol Corporate Standard, Chapter 3')
ON CONFLICT (code) DO NOTHING;

-- Organizations (root entities - parent companies, groups)
CREATE TABLE IF NOT EXISTS organizations (
    org_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_org_id       UUID REFERENCES organizations(org_id),  -- For holding company structures
    name                VARCHAR(300) NOT NULL,
    legal_name          VARCHAR(300),
    registration_number VARCHAR(100),  -- CIN for India, company registration elsewhere
    tax_id              VARCHAR(100),  -- GSTIN, PAN, etc.
    country             VARCHAR(100) DEFAULT 'INDIA',
    address             TEXT,
    city                VARCHAR(100),
    state               VARCHAR(100),
    postal_code         VARCHAR(20),
    website             VARCHAR(200),
    industry_sector     VARCHAR(100),
    industry_subsector  VARCHAR(100),
    consolidation_approach_id UUID REFERENCES consolidation_approaches(approach_id),
    -- GHGP base year for the organization
    base_year           INTEGER,
    base_year_recalculation_policy JSONB,  -- Triggers, thresholds, methodology
    -- Net zero / targets
    net_zero_target_year INTEGER,
    net_zero_target_scope VARCHAR(50),  -- 'scope_1_2', 'scope_1_2_3', 'scope_1_2_3_plus'
    -- Metadata
    is_active           BOOLEAN DEFAULT TRUE,
    is_verified         BOOLEAN DEFAULT FALSE,
    verified_by         UUID REFERENCES users(id),
    verified_at         TIMESTAMP,
    created_by          UUID REFERENCES users(id),
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW()
);

-- Business Units / Subsidiaries / Divisions
CREATE TABLE IF NOT EXISTS business_units (
    bu_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id              UUID NOT NULL REFERENCES organizations(org_id),
    parent_bu_id        UUID REFERENCES business_units(bu_id),  -- Nested BUs
    name                VARCHAR(300) NOT NULL,
    code                VARCHAR(50),  -- Short code for reporting
    legal_entity_id     UUID,  -- Reference to legal entity if separate
    consolidation_approach_id UUID REFERENCES consolidation_approaches(approach_id),
    equity_share_pct    NUMERIC(5,2),  -- For equity share consolidation
    country             VARCHAR(100),
    address             TEXT,
    city                VARCHAR(100),
    state               VARCHAR(100),
    postal_code         VARCHAR(20),
    -- GHGP boundary
    includes_scope_1    BOOLEAN DEFAULT TRUE,
    includes_scope_2    BOOLEAN DEFAULT TRUE,
    includes_scope_3    BOOLEAN DEFAULT FALSE,
    -- Metadata
    is_active           BOOLEAN DEFAULT TRUE,
    created_by          UUID REFERENCES users(id),
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW()
);

-- Organization Members (linking users to orgs/BUs with roles)
CREATE TABLE IF NOT EXISTS organization_members (
    member_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id              UUID NOT NULL REFERENCES organizations(org_id),
    bu_id               UUID REFERENCES business_units(bu_id),
    user_id             UUID NOT NULL REFERENCES users(id),
    role                VARCHAR(50) NOT NULL,  -- 'owner', 'admin', 'manager', 'viewer', 'emissions_lead', 'verifier'
    permissions         JSONB DEFAULT '{}',  -- Granular permissions
    -- GHGP responsibilities
    can_define_boundaries BOOLEAN DEFAULT FALSE,
    can_approve_emissions BOOLEAN DEFAULT FALSE,
    can_submit_verification BOOLEAN DEFAULT FALSE,
    -- Metadata
    joined_at           TIMESTAMP DEFAULT NOW(),
    left_at             TIMESTAMP,
    is_active           BOOLEAN DEFAULT TRUE,
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW(),
    UNIQUE (org_id, bu_id, user_id)
);

-- Organization Hierarchy Closure Table (for efficient ancestor/descendant queries)
CREATE TABLE IF NOT EXISTS organization_hierarchy (
    org_id              UUID NOT NULL REFERENCES organizations(org_id),
    ancestor_org_id     UUID NOT NULL REFERENCES organizations(org_id),
    depth               INTEGER NOT NULL,  -- 0 = self, 1 = parent, 2 = grandparent, etc.
    PRIMARY KEY (org_id, ancestor_org_id)
);

-- Business Unit Hierarchy Closure Table
CREATE TABLE IF NOT EXISTS business_unit_hierarchy (
    bu_id               UUID NOT NULL REFERENCES business_units(bu_id),
    ancestor_bu_id      UUID NOT NULL REFERENCES business_units(bu_id),
    depth               INTEGER NOT NULL,
    PRIMARY KEY (bu_id, ancestor_bu_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_organizations_parent ON organizations(parent_org_id);
CREATE INDEX IF NOT EXISTS idx_organizations_active ON organizations(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_business_units_org ON business_units(org_id);
CREATE INDEX IF NOT EXISTS idx_business_units_parent ON business_units(parent_bu_id);
CREATE INDEX IF NOT EXISTS idx_business_units_active ON business_units(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_bu ON organization_members(bu_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_hierarchy_org ON organization_hierarchy(org_id);
CREATE INDEX IF NOT EXISTS idx_org_hierarchy_ancestor ON organization_hierarchy(ancestor_org_id);
CREATE INDEX IF NOT EXISTS idx_bu_hierarchy_bu ON business_unit_hierarchy(bu_id);
CREATE INDEX IF NOT EXISTS idx_bu_hierarchy_ancestor ON business_unit_hierarchy(ancestor_bu_id);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_organizations_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON organizations;
CREATE TRIGGER trg_organizations_updated_at
BEFORE UPDATE ON organizations
FOR EACH ROW EXECUTE FUNCTION update_organizations_updated_at();

CREATE OR REPLACE FUNCTION update_business_units_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_business_units_updated_at ON business_units;
CREATE TRIGGER trg_business_units_updated_at
BEFORE UPDATE ON business_units
FOR EACH ROW EXECUTE FUNCTION update_business_units_updated_at();

CREATE OR REPLACE FUNCTION update_org_members_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_org_members_updated_at ON organization_members;
CREATE TRIGGER trg_org_members_updated_at
BEFORE UPDATE ON organization_members
FOR EACH ROW EXECUTE FUNCTION update_org_members_updated_at();

-- Function to maintain hierarchy closure tables
CREATE OR REPLACE FUNCTION maintain_org_hierarchy()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Self-reference
        INSERT INTO organization_hierarchy (org_id, ancestor_org_id, depth)
        VALUES (NEW.org_id, NEW.org_id, 0);
        -- Ancestors
        INSERT INTO organization_hierarchy (org_id, ancestor_org_id, depth)
        SELECT NEW.org_id, ancestor_org_id, depth + 1
        FROM organization_hierarchy
        WHERE org_id = NEW.parent_org_id;
    ELSIF TG_OP = 'UPDATE' AND NEW.parent_org_id IS DISTINCT FROM OLD.parent_org_id THEN
        -- Remove old hierarchy
        DELETE FROM organization_hierarchy WHERE org_id = NEW.org_id;
        -- Insert new hierarchy
        INSERT INTO organization_hierarchy (org_id, ancestor_org_id, depth)
        VALUES (NEW.org_id, NEW.org_id, 0);
        INSERT INTO organization_hierarchy (org_id, ancestor_org_id, depth)
        SELECT NEW.org_id, ancestor_org_id, depth + 1
        FROM organization_hierarchy
        WHERE org_id = NEW.parent_org_id;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM organization_hierarchy WHERE org_id = OLD.org_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_maintain_org_hierarchy ON organizations;
CREATE TRIGGER trg_maintain_org_hierarchy
AFTER INSERT OR UPDATE OR DELETE ON organizations
FOR EACH ROW EXECUTE FUNCTION maintain_org_hierarchy();

-- Function to maintain business unit hierarchy closure
CREATE OR REPLACE FUNCTION maintain_bu_hierarchy()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO business_unit_hierarchy (bu_id, ancestor_bu_id, depth)
        VALUES (NEW.bu_id, NEW.bu_id, 0);
        INSERT INTO business_unit_hierarchy (bu_id, ancestor_bu_id, depth)
        SELECT NEW.bu_id, ancestor_bu_id, depth + 1
        FROM business_unit_hierarchy
        WHERE bu_id = NEW.parent_bu_id;
    ELSIF TG_OP = 'UPDATE' AND NEW.parent_bu_id IS DISTINCT FROM OLD.parent_bu_id THEN
        DELETE FROM business_unit_hierarchy WHERE bu_id = NEW.bu_id;
        INSERT INTO business_unit_hierarchy (bu_id, ancestor_bu_id, depth)
        VALUES (NEW.bu_id, NEW.bu_id, 0);
        INSERT INTO business_unit_hierarchy (bu_id, ancestor_bu_id, depth)
        SELECT NEW.bu_id, ancestor_bu_id, depth + 1
        FROM business_unit_hierarchy
        WHERE bu_id = NEW.parent_bu_id;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM business_unit_hierarchy WHERE bu_id = OLD.bu_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_maintain_bu_hierarchy ON business_units;
CREATE TRIGGER trg_maintain_bu_hierarchy
AFTER INSERT OR UPDATE OR DELETE ON business_units
FOR EACH ROW EXECUTE FUNCTION maintain_bu_hierarchy();

COMMIT;