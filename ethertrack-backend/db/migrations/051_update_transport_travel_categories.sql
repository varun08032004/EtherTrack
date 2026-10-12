-- Migration: Update activity categories to use new transport/travel factors

BEGIN;

-- Update UPSTREAM_TRANSPORT to use courier factor
UPDATE activity_categories 
SET suggested_factor_id = (SELECT factor_id FROM emission_factors WHERE factor_code = 'TRANSPORT_COURIER_IPCC_2006')
WHERE category_code = 'UPSTREAM_TRANSPORT';

-- Update BUSINESS_TRAVEL_AIR to use air travel factor
UPDATE activity_categories 
SET suggested_factor_id = (SELECT factor_id FROM emission_factors WHERE factor_code = 'TRAVEL_AIR_IPCC_2006')
WHERE category_code = 'BUSINESS_TRAVEL_AIR';

-- Update BUSINESS_TRAVEL_RAIL to use rail travel factor
UPDATE activity_categories 
SET suggested_factor_id = (SELECT factor_id FROM emission_factors WHERE factor_code = 'TRAVEL_RAIL_IPCC_2006')
WHERE category_code = 'BUSINESS_TRAVEL_RAIL';

-- Update BUSINESS_TRAVEL_ROAD to use road travel factor
UPDATE activity_categories 
SET suggested_factor_id = (SELECT factor_id FROM emission_factors WHERE factor_code = 'TRAVEL_ROAD_IPCC_2006')
WHERE category_code = 'BUSINESS_TRAVEL_ROAD';

-- Update BUSINESS_TRAVEL (general) to use road travel factor as default
UPDATE activity_categories 
SET suggested_factor_id = (SELECT factor_id FROM emission_factors WHERE factor_code = 'TRAVEL_ROAD_IPCC_2006')
WHERE category_code = 'BUSINESS_TRAVEL';

-- Update DOWNSTREAM_TRANSPORT to use courier factor
UPDATE activity_categories 
SET suggested_factor_id = (SELECT factor_id FROM emission_factors WHERE factor_code = 'TRANSPORT_COURIER_IPCC_2006')
WHERE category_code = 'DOWNSTREAM_TRANSPORT';

-- Update EMPLOYEE_COMMUTING to use road travel factor
UPDATE activity_categories 
SET suggested_factor_id = (SELECT factor_id FROM emission_factors WHERE factor_code = 'TRAVEL_ROAD_IPCC_2006')
WHERE category_code = 'EMPLOYEE_COMMUTING';

COMMIT;