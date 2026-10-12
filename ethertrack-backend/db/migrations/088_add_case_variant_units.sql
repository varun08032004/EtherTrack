-- 088_add_case_variant_units.sql
-- Add case-variant units to the units table so get_conversion_at_date works with standard casing

BEGIN;

-- Add kL as derived unit from L
DO $$
DECLARE
    l_id UUID;
    kl_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO l_id FROM units WHERE unit_code = 'L' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'kL' AND is_active = TRUE) INTO kl_exists;
    
    IF l_id IS NOT NULL AND NOT kl_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('kL', 'Kilolitre', 'kL', 'VOLUME', 'SI', l_id, 1000, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add KL as derived unit from L
DO $$
DECLARE
    l_id UUID;
    kl_upper_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO l_id FROM units WHERE unit_code = 'L' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'KL' AND is_active = TRUE) INTO kl_upper_exists;
    
    IF l_id IS NOT NULL AND NOT kl_upper_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('KL', 'Kilolitre', 'KL', 'VOLUME', 'SI', l_id, 1000, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add ml as derived unit from L
DO $$
DECLARE
    l_id UUID;
    ml_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO l_id FROM units WHERE unit_code = 'L' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'ml' AND is_active = TRUE) INTO ml_exists;
    
    IF l_id IS NOT NULL AND NOT ml_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('ml', 'Millilitre', 'ml', 'VOLUME', 'SI', l_id, 0.001, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add KWH as derived unit from kWh
DO $$
DECLARE
    kwh_id UUID;
    kwh_upper_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO kwh_id FROM units WHERE unit_code = 'kWh' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'KWH' AND is_active = TRUE) INTO kwh_upper_exists;
    
    IF kwh_id IS NOT NULL AND NOT kwh_upper_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('KWH', 'Kilowatt Hour', 'KWH', 'ENERGY', 'SI', kwh_id, 1, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add MWH as derived unit from MWh
DO $$
DECLARE
    mwh_id UUID;
    mwh_upper_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO mwh_id FROM units WHERE unit_code = 'MWh' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'MWH' AND is_active = TRUE) INTO mwh_upper_exists;
    
    IF mwh_id IS NOT NULL AND NOT mwh_upper_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('MWH', 'Megawatt Hour', 'MWH', 'ENERGY', 'SI', mwh_id, 1, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add GWH as derived unit from GWh
DO $$
DECLARE
    gwh_id UUID;
    gwh_upper_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO gwh_id FROM units WHERE unit_code = 'GWh' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'GWH' AND is_active = TRUE) INTO gwh_upper_exists;
    
    IF gwh_id IS NOT NULL AND NOT gwh_upper_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('GWH', 'Gigawatt Hour', 'GWH', 'ENERGY', 'SI', gwh_id, 1, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add kg variants
DO $$
DECLARE
    kg_id UUID;
    kg_upper_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO kg_id FROM units WHERE unit_code = 'kg' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'KG' AND is_active = TRUE) INTO kg_upper_exists;
    
    IF kg_id IS NOT NULL AND NOT kg_upper_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('KG', 'Kilogram', 'KG', 'MASS', 'SI', kg_id, 1, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add t (tonne) variants
DO $$
DECLARE
    t_id UUID;
    t_upper_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO t_id FROM units WHERE unit_code = 't' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'T' AND is_active = TRUE) INTO t_upper_exists;
    
    IF t_id IS NOT NULL AND NOT t_upper_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('T', 'Tonne', 'T', 'MASS', 'SI', t_id, 1, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

-- Add L variants
DO $$
DECLARE
    l_id UUID;
    l_lower_exists BOOLEAN;
BEGIN
    SELECT unit_id INTO l_id FROM units WHERE unit_code = 'L' AND base_unit_id IS NULL AND is_active = TRUE LIMIT 1;
    SELECT EXISTS(SELECT 1 FROM units WHERE unit_code = 'l' AND is_active = TRUE) INTO l_lower_exists;
    
    IF l_id IS NOT NULL AND NOT l_lower_exists THEN
        INSERT INTO units (unit_code, name, symbol, dimension, system, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active, created_by)
        VALUES ('l', 'Litre', 'l', 'VOLUME', 'SI', l_id, 1, 0, FALSE, FALSE, TRUE, 'c83408a5-926c-4c45-b9c8-48e1c35d3c20');
    END IF;
END $$;

COMMIT;