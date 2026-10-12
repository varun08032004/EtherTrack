-- Migration: Update activity_categories to point to new India-specific emission factors

BEGIN;

-- Update suggested_factor_id for India-specific factors

-- STATIONARY_COMBUSTION_DIESEL -> IN-DIESEL-HSD-STATIONARY-2024
UPDATE activity_categories 
SET suggested_factor_id = '1304429c-f0cb-4c34-ac2e-512e0210b1d9'
WHERE category_code = 'STATIONARY_COMBUSTION_DIESEL';

-- STATIONARY_COMBUSTION_LPG -> IN-LPG-COMMERCIAL-2024
UPDATE activity_categories 
SET suggested_factor_id = '39833374-9ccb-4afa-a401-ec5098f89030'
WHERE category_code = 'STATIONARY_COMBUSTION_LPG';

-- STATIONARY_COMBUSTION_NATURAL_GAS -> IN-PNG-STATIONARY-2024 (for stationary PNG)
UPDATE activity_categories 
SET suggested_factor_id = 'd300df01-12fc-4158-969f-6d5b3a11afff'
WHERE category_code = 'STATIONARY_COMBUSTION_NATURAL_GAS';

-- STATIONARY_COMBUSTION_COAL -> IN-COAL-BITUMINOUS-2024
UPDATE activity_categories 
SET suggested_factor_id = 'f0d57b87-f592-414d-844a-2007590a1a5e'
WHERE category_code = 'STATIONARY_COMBUSTION_COAL';

-- PURCHASED_ELECTRICITY -> IN-GRID-AVG-2024 (India-specific grid average)
UPDATE activity_categories 
SET suggested_factor_id = '76098be0-de54-46e0-a7e4-3ce095ef6ab4'
WHERE category_code = 'PURCHASED_ELECTRICITY';

-- REFRIGERANT_R410A -> IN-R410A-GWP-2024
UPDATE activity_categories 
SET suggested_factor_id = '503c6706-7507-45a1-a18b-5f280af92149'
WHERE category_code = 'REFRIGERANT_R410A';

-- UPSTREAM_TRANSPORT -> IN-COURIER-LASTMILE-2024 (for courier/last mile)
UPDATE activity_categories 
SET suggested_factor_id = '0338551d-5e06-4b4a-b3d0-011cd226bd39'
WHERE category_code = 'UPSTREAM_TRANSPORT';

-- BUSINESS_TRAVEL -> IN-RAIL-PASSENGER-2024 (for rail travel)
UPDATE activity_categories 
SET suggested_factor_id = '24e93d76-934a-4d46-95fb-5fbb3e92a5f0'
WHERE category_code = 'BUSINESS_TRAVEL';

-- BUSINESS_TRAVEL_AIR -> IN-AIR-DOM-ECONOMY-2024
UPDATE activity_categories 
SET suggested_factor_id = '88cdc7b5-ad46-4367-a741-ae61ecdd09c5'
WHERE category_code = 'BUSINESS_TRAVEL_AIR';

-- BUSINESS_TRAVEL_RAIL -> IN-RAIL-PASSENGER-2024
UPDATE activity_categories 
SET suggested_factor_id = '24e93d76-934a-4d46-95fb-5fbb3e92a5f0'
WHERE category_code = 'BUSINESS_TRAVEL_RAIL';

-- BUSINESS_TRAVEL_ROAD -> IN-CNG-TRANSPORT-2024 (for road travel using CNG)
UPDATE activity_categories 
SET suggested_factor_id = 'c9c2d4d2-fcfd-4f43-99b2-b36cce105bd8'
WHERE category_code = 'BUSINESS_TRAVEL_ROAD';

-- DOWNSTREAM_TRANSPORT -> IN-ROAD-FREIGHT-HGV-2024
UPDATE activity_categories 
SET suggested_factor_id = '4f9d591c-5dd5-491f-98f5-9c619b2bdd0b'
WHERE category_code = 'DOWNSTREAM_TRANSPORT';

-- EMPLOYEE_COMMUTING -> IN-CNG-TRANSPORT-2024 (for CNG commuting)
UPDATE activity_categories 
SET suggested_factor_id = 'c9c2d4d2-fcfd-4f43-99b2-b36cce105bd8'
WHERE category_code = 'EMPLOYEE_COMMUTING';

-- WASTE_LANDFILL -> IN-HAZ-WASTE-LANDFILL-2024
UPDATE activity_categories 
SET suggested_factor_id = '1709d83b-bd7e-4567-b3f9-07eb08a297e2'
WHERE category_code = 'WASTE_LANDFILL';

-- WASTE_RECYCLING -> IN-METAL-RECYCLING-2024
UPDATE activity_categories 
SET suggested_factor_id = '2dcef86a-3725-47f4-a7a4-2d3eb68af86a'
WHERE category_code = 'WASTE_RECYCLING';

-- PURCHASED_GOODS_SERVICES -> IN-PAPER-AVG-2024
UPDATE activity_categories 
SET suggested_factor_id = 'cd96b67f-a951-4e3b-a51e-efc3d62f0367'
WHERE category_code = 'PURCHASED_GOODS_SERVICES';

-- REFRIGERANT_R410A (already updated above)

COMMIT;