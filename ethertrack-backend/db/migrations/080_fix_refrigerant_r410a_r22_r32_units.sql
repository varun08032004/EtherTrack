-- Fix R410A, R22, R32 factor unit inconsistency: factor_value uses GWP (kgCO2e/kg) but unit_numerator says 'tCO2e'
-- GWP values are in kgCO2e per kg refrigerant. To get tCO2e/kg, divide by 1000.
-- R410A: GWP 2088 → 2.088 tCO2e/kg
-- R22: GWP 1810 → 1.810 tCO2e/kg
-- R32: GWP 675 → 0.675 tCO2e/kg
-- R134A was already fixed in migration 078 (1430 → 1.43 tCO2e/kg)

-- Fix R410A (both factor codes)
UPDATE emission_factors
SET 
    factor_value = '2.08800000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg',
    updated_at = NOW()
WHERE factor_code IN ('REFRIGERANT_R410A_IPCC_2006', 'IN-R410A-GWP-2024');

UPDATE emission_factor_versions
SET 
    factor_value = '2.08800000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg'
WHERE factor_id IN (
    SELECT factor_id FROM emission_factors 
    WHERE factor_code IN ('REFRIGERANT_R410A_IPCC_2006', 'IN-R410A-GWP-2024')
);

-- Fix R22
UPDATE emission_factors
SET 
    factor_value = '1.81000000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg',
    updated_at = NOW()
WHERE factor_code = 'REFRIGERANT_R22_IPCC_2006';

UPDATE emission_factor_versions
SET 
    factor_value = '1.81000000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg'
WHERE factor_id = (
    SELECT factor_id FROM emission_factors WHERE factor_code = 'REFRIGERANT_R22_IPCC_2006'
);

-- Fix R32
UPDATE emission_factors
SET 
    factor_value = '0.67500000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg',
    updated_at = NOW()
WHERE factor_code = 'REFRIGERANT_R32_IPCC_2006';

UPDATE emission_factor_versions
SET 
    factor_value = '0.67500000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg'
WHERE factor_id = (
    SELECT factor_id FROM emission_factors WHERE factor_code = 'REFRIGERANT_R32_IPCC_2006'
);

-- Verify the fixes
SELECT factor_code, factor_value, unit_numerator, unit_denominator
FROM emission_factors
WHERE factor_code LIKE '%R410A%' 
   OR factor_code LIKE '%R22%' 
   OR factor_code LIKE '%R32%' 
   OR factor_code LIKE '%R134%'
ORDER BY factor_code;