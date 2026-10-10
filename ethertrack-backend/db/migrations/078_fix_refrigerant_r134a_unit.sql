-- Fix R134A factor unit inconsistency: unit_numerator should be 'tCO2e' not 'kgCO2e'
-- Factor value 1430 kgCO2e/kg = 1.43 tCO2e/kg
-- GWP of R134A is 1430 (IPCC AR4) or 1300 (AR5) or 1430 (AR6)

UPDATE emission_factors
SET 
    factor_value = '1.43000000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg',
    updated_at = NOW()
WHERE factor_code = 'REFRIGERANT_R134A_IPCC_2006';

-- Also update the factor version
UPDATE emission_factor_versions
SET 
    factor_value = '1.43000000',
    unit_numerator = 'tCO2e',
    unit_denominator = 'kg',
    updated_at = NOW()
WHERE factor_id = (
    SELECT factor_id FROM emission_factors WHERE factor_code = 'REFRIGERANT_R134A_IPCC_2006'
);

-- Verify the fix
SELECT factor_code, factor_value, unit_numerator, unit_denominator
FROM emission_factors
WHERE factor_code LIKE 'REFRIGERANT%';