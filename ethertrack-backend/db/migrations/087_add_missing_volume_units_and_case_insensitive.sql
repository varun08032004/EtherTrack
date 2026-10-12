-- 087_add_missing_volume_units_and_case_insensitive.sql
-- Add missing volume unit aliases and fix case sensitivity

BEGIN;

-- Add kL as alias for kl, add mL alias, add proper case variants
-- First, let's add the kL unit with proper casing as an alias
-- We'll insert unit aliases or add new units

-- Check if kl exists and add kL as alias
DO $$
DECLARE
    kl_id UUID;
BEGIN
    SELECT unit_id INTO kl_id FROM units WHERE unit_code = 'kl' AND is_active = TRUE LIMIT 1;
    IF kl_id IS NOT NULL THEN
        -- Insert alias for kL
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kl_id, 'kL')
        ON CONFLICT DO NOTHING;
    ELSE
        -- Insert kL as derived unit from L
        INSERT INTO units (unit_code, name, symbol, base_unit_id, multiplier_to_base, offset_value, is_base_unit, is_custom, is_active)
        SELECT 'kL', 'Kilolitre', 'kL', unit_id, 1000, 0, FALSE, FALSE, TRUE
        FROM units WHERE unit_code = 'L' AND base_unit_id IS NULL LIMIT 1
        ON CONFLICT (unit_code) DO NOTHING;
    END IF;
END $$;

-- Add mL alias if not exists
DO $$
DECLARE
    ml_id UUID;
BEGIN
    SELECT unit_id INTO ml_id FROM units WHERE unit_code = 'mL' AND is_active = TRUE LIMIT 1;
    IF ml_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (ml_id, 'ml')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Add kWh alias if not exists
DO $$
DECLARE
    kwh_id UUID;
BEGIN
    SELECT unit_id INTO kwh_id FROM units WHERE unit_code = 'kWh' AND is_active = TRUE LIMIT 1;
    IF kwh_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kwh_id, 'KWH')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kwh_id, 'kwh')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Add MWh alias
DO $$
DECLARE
    mwh_id UUID;
BEGIN
    SELECT unit_id INTO mwh_id FROM units WHERE unit_code = 'MWh' AND is_active = TRUE LIMIT 1;
    IF mwh_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (mwh_id, 'mwh')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (mwh_id, 'MWH')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Add GWh alias
DO $$
DECLARE
    gwh_id UUID;
BEGIN
    SELECT unit_id INTO gwh_id FROM units WHERE unit_code = 'GWh' AND is_active = TRUE LIMIT 1;
    IF gwh_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (gwh_id, 'gwh')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (gwh_id, 'GWH')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Add kg alias
DO $$
DECLARE
    kg_id UUID;
BEGIN
    SELECT unit_id INTO kg_id FROM units WHERE unit_code = 'kg' AND is_active = TRUE LIMIT 1;
    IF kg_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kg_id, 'KG')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Add t alias
DO $$
DECLARE
    t_id UUID;
BEGIN
    SELECT unit_id INTO t_id FROM units WHERE unit_code = 't' AND is_active = TRUE LIMIT 1;
    IF t_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (t_id, 'T')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (t_id, 'tonne')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (t_id, 'ton')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Add L alias
DO $$
DECLARE
    l_id UUID;
BEGIN
    SELECT unit_id INTO l_id FROM units WHERE unit_code = 'L' AND is_active = TRUE LIMIT 1;
    IF l_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (l_id, 'l')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (l_id, 'litre')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (l_id, 'liter')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- Add kl aliases
DO $$
DECLARE
    kl_id UUID;
BEGIN
    SELECT unit_id INTO kl_id FROM units WHERE unit_code = 'kl' AND is_active = TRUE LIMIT 1;
    IF kl_id IS NOT NULL THEN
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kl_id, 'kL')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kl_id, 'KL')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kl_id, 'kilolitre')
        ON CONFLICT DO NOTHING;
        INSERT INTO unit_aliases (unit_id, alias) VALUES (kl_id, 'kiloliter')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

COMMIT;