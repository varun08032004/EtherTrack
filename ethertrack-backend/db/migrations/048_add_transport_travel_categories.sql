-- Migration: Add missing activity categories for transport and business travel
-- These are needed for factor resolution to work with the AI extraction activity types

BEGIN;

-- UPSTREAM_TRANSPORT category (Scope 3 - Category 4)
INSERT INTO activity_categories (
    template_id,
    category_code,
    name,
    description,
    ghg_scope,
    suggested_factor_id,
    required_fields,
    unit_options,
    is_active
) 
SELECT 
    mt.template_id,
    'UPSTREAM_TRANSPORT',
    'Upstream Transportation and Distribution',
    'Transportation and distribution of products purchased by the reporting company in vehicles not owned or controlled by the reporting company',
    3,
    ef.factor_id,
    '["quantity", "unit", "date", "distance", "weight"]'::jsonb,
    '["tkm", "km", "tonne-km", "shipment"]'::jsonb,
    true
FROM methodology_templates mt, emission_factors ef
WHERE mt.template_code = 'GHG_PROTOCOL_CORPORATE'
  AND ef.factor_code = 'FUEL_DIESEL_IPCC_2006'
  AND NOT EXISTS (
    SELECT 1 FROM activity_categories ac 
    WHERE ac.category_code = 'UPSTREAM_TRANSPORT' AND ac.template_id = mt.template_id
  );

-- BUSINESS_TRAVEL_AIR category (Scope 3 - Category 6)
INSERT INTO activity_categories (
    template_id,
    category_code,
    name,
    description,
    ghg_scope,
    suggested_factor_id,
    required_fields,
    unit_options,
    is_active
)
SELECT 
    mt.template_id,
    'BUSINESS_TRAVEL_AIR',
    'Business Travel - Air',
    'Air travel for business purposes',
    3,
    ef.factor_id,
    '["quantity", "unit", "date", "origin", "destination", "class"]'::jsonb,
    '["pkm", "km", "passenger-km"]'::jsonb,
    true
FROM methodology_templates mt, emission_factors ef
WHERE mt.template_code = 'GHG_PROTOCOL_CORPORATE'
  AND ef.factor_code = 'REFRIGERANT_R410A_IPCC_2006' -- Placeholder, will update
  AND NOT EXISTS (
    SELECT 1 FROM activity_categories ac 
    WHERE ac.category_code = 'BUSINESS_TRAVEL_AIR' AND ac.template_id = mt.template_id
  );

-- BUSINESS_TRAVEL_RAIL category (Scope 3 - Category 6)
INSERT INTO activity_categories (
    template_id,
    category_code,
    name,
    description,
    ghg_scope,
    suggested_factor_id,
    required_fields,
    unit_options,
    is_active
)
SELECT 
    mt.template_id,
    'BUSINESS_TRAVEL_RAIL',
    'Business Travel - Rail',
    'Rail travel for business purposes',
    3,
    ef.factor_id,
    '["quantity", "unit", "date", "origin", "destination", "class"]'::jsonb,
    '["pkm", "km", "passenger-km"]'::jsonb,
    true
FROM methodology_templates mt, emission_factors ef
WHERE mt.template_code = 'GHG_PROTOCOL_CORPORATE'
  AND ef.factor_code = 'REFRIGERANT_R410A_IPCC_2006' -- Placeholder
  AND NOT EXISTS (
    SELECT 1 FROM activity_categories ac 
    WHERE ac.category_code = 'BUSINESS_TRAVEL_RAIL' AND ac.template_id = mt.template_id
  );

-- BUSINESS_TRAVEL_ROAD category (Scope 3 - Category 6)
INSERT INTO activity_categories (
    template_id,
    category_code,
    name,
    description,
    ghg_scope,
    suggested_factor_id,
    required_fields,
    unit_options,
    is_active
)
SELECT 
    mt.template_id,
    'BUSINESS_TRAVEL_ROAD',
    'Business Travel - Road',
    'Road travel for business purposes (taxi, car rental, employee vehicle)',
    3,
    ef.factor_id,
    '["quantity", "unit", "date", "origin", "destination"]'::jsonb,
    '["km", "pkm", "passenger-km"]'::jsonb,
    true
FROM methodology_templates mt, emission_factors ef
WHERE mt.template_code = 'GHG_PROTOCOL_CORPORATE'
  AND ef.factor_code = 'FUEL_DIESEL_IPCC_2006'
  AND NOT EXISTS (
    SELECT 1 FROM activity_categories ac 
    WHERE ac.category_code = 'BUSINESS_TRAVEL_ROAD' AND ac.template_id = mt.template_id
  );

-- BUSINESS_TRAVEL (general) category (Scope 3 - Category 6)
INSERT INTO activity_categories (
    template_id,
    category_code,
    name,
    description,
    ghg_scope,
    suggested_factor_id,
    required_fields,
    unit_options,
    is_active
)
SELECT 
    mt.template_id,
    'BUSINESS_TRAVEL',
    'Business Travel',
    'All business travel including air, rail, and road',
    3,
    ef.factor_id,
    '["quantity", "unit", "date", "origin", "destination", "mode"]'::jsonb,
    '["pkm", "km", "passenger-km", "km"]'::jsonb,
    true
FROM methodology_templates mt, emission_factors ef
WHERE mt.template_code = 'GHG_PROTOCOL_CORPORATE'
  AND ef.factor_code = 'FUEL_DIESEL_IPCC_2006'
  AND NOT EXISTS (
    SELECT 1 FROM activity_categories ac 
    WHERE ac.category_code = 'BUSINESS_TRAVEL' AND ac.template_id = mt.template_id
  );

-- EMPLOYEE_COMMUTING category (Scope 3 - Category 7)
INSERT INTO activity_categories (
    template_id,
    category_code,
    name,
    description,
    ghg_scope,
    suggested_factor_id,
    required_fields,
    unit_options,
    is_active
)
SELECT 
    mt.template_id,
    'EMPLOYEE_COMMUTING',
    'Employee Commuting',
    'Transportation of employees between their homes and worksites',
    3,
    ef.factor_id,
    '["quantity", "unit", "date", "mode", "distance"]'::jsonb,
    '["pkm", "km", "passenger-km"]'::jsonb,
    true
FROM methodology_templates mt, emission_factors ef
WHERE mt.template_code = 'GHG_PROTOCOL_CORPORATE'
  AND ef.factor_code = 'FUEL_DIESEL_IPCC_2006'
  AND NOT EXISTS (
    SELECT 1 FROM activity_categories ac 
    WHERE ac.category_code = 'EMPLOYEE_COMMUTING' AND ac.template_id = mt.template_id
  );

-- DOWNSTREAM_TRANSPORT category (Scope 3 - Category 9)
INSERT INTO activity_categories (
    template_id,
    category_code,
    name,
    description,
    ghg_scope,
    suggested_factor_id,
    required_fields,
    unit_options,
    is_active
)
SELECT 
    mt.template_id,
    'DOWNSTREAM_TRANSPORT',
    'Downstream Transportation and Distribution',
    'Transportation and distribution of products sold by the reporting company',
    3,
    ef.factor_id,
    '["quantity", "unit", "date", "distance", "weight"]'::jsonb,
    '["tkm", "km", "tonne-km", "shipment"]'::jsonb,
    true
FROM methodology_templates mt, emission_factors ef
WHERE mt.template_code = 'GHG_PROTOCOL_CORPORATE'
  AND ef.factor_code = 'FUEL_DIESEL_IPCC_2006'
  AND NOT EXISTS (
    SELECT 1 FROM activity_categories ac 
    WHERE ac.category_code = 'DOWNSTREAM_TRANSPORT' AND ac.template_id = mt.template_id
  );

-- PURCHASED_HEAT category (Scope 2) - map to STEAM_PURCHASED
-- Already exists as STEAM_PURCHASED

COMMIT;