-- Migration: Add test facilities for Pune and Chennai plants

BEGIN;

-- Create test organization if not exists
INSERT INTO organizations (org_id, name, legal_name, country, is_active, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Test Organization',
    'Test Organization Pvt Ltd',
    'INDIA',
    true,
    NOW(),
    NOW()
) ON CONFLICT (org_id) DO NOTHING;

-- Create test business unit if not exists
INSERT INTO business_units (bu_id, org_id, name, code, country, is_active, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    'Manufacturing Division',
    'MFG-DIV',
    'INDIA',
    true,
    NOW(),
    NOW()
) ON CONFLICT (bu_id) DO NOTHING;

-- Create test user if not exists (for created_by)
INSERT INTO users (id, email, full_name, password_hash, is_active, created_at, updated_at)
VALUES (
    'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
    'test@example.com',
    'Test User',
    '$2b$10$dummyhash', -- dummy password hash
    true,
    NOW(),
    NOW()
) ON CONFLICT (id) DO NOTHING;

INSERT INTO facilities (
    facility_id,
    bu_id,
    org_id,
    facility_type_id,
    name,
    code,
    country,
    address,
    city,
    state,
    postal_code,
    coordinates,
    commissioning_date,
    decommissioning_date,
    capacity,
    operating_hours,
    includes_scope_1,
    includes_scope_2,
    includes_scope_3,
    ownership_type,
    control_type,
    equity_share_pct,
    is_active,
    created_by,
    created_at,
    updated_at
) VALUES (
    '00000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    (SELECT type_id FROM facility_types WHERE code = 'MANUFACTURING' LIMIT 1),
    'Pune Manufacturing Plant',
    'PUNE-PLANT-001',
    'INDIA',
    '123 Industrial Estate, Pune, Maharashtra, India',
    'Pune',
    'Maharashtra',
    '411001',
    '{"lat": 18.5204, "lng": 73.8567}',
    '2020-01-01',
    null,
    '{"value": 10000, "unit": "sqft"}'::jsonb,
    '{"hours_per_day": 24, "days_per_week": 7}'::jsonb,
    true,
    true,
    false,
    'OWNED',
    'OPERATIONAL',
    100.00,
    true,
    'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
    NOW(),
    NOW()
) ON CONFLICT (facility_id) DO NOTHING;

INSERT INTO facilities (
    facility_id,
    bu_id,
    org_id,
    facility_type_id,
    name,
    code,
    country,
    address,
    city,
    state,
    postal_code,
    coordinates,
    commissioning_date,
    decommissioning_date,
    capacity,
    operating_hours,
    includes_scope_1,
    includes_scope_2,
    includes_scope_3,
    ownership_type,
    control_type,
    equity_share_pct,
    is_active,
    created_by,
    created_at,
    updated_at
) VALUES (
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    (SELECT type_id FROM facility_types WHERE code = 'MANUFACTURING' LIMIT 1),
    'Chennai Plant',
    'CHENNAI-PLANT-001',
    'INDIA',
    '456 Industrial Corridor, Chennai, Tamil Nadu, India',
    'Chennai',
    'Tamil Nadu',
    '600001',
    '{"lat": 13.0827, "lng": 80.2707}',
    '2019-06-15',
    null,
    '{"value": 8000, "unit": "sqft"}'::jsonb,
    '{"hours_per_day": 24, "days_per_week": 7}'::jsonb,
    true,
    true,
    false,
    'OWNED',
    'OPERATIONAL',
    100.00,
    true,
    'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
    NOW(),
    NOW()
) ON CONFLICT (facility_id) DO NOTHING;

COMMIT;