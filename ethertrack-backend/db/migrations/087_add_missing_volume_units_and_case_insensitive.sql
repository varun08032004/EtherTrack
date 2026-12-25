-- 087_add_missing_volume_units_and_case_insensitive.sql
-- Add missing volume unit aliases and fix case sensitivity
-- Only proceed if units and unit_aliases tables exist

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'units') 
       AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'unit_aliases') THEN
        
        -- Add kL as alias for kl
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'kL' FROM units u WHERE u.unit_code = 'kl' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'KL' FROM units u WHERE u.unit_code = 'kl' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'kilolitre' FROM units u WHERE u.unit_code = 'kl' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'kiloliter' FROM units u WHERE u.unit_code = 'kl' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Add mL alias
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'ml' FROM units u WHERE u.unit_code = 'mL' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Add kWh aliases
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'KWH' FROM units u WHERE u.unit_code = 'kWh' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'kwh' FROM units u WHERE u.unit_code = 'kWh' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Add MWh aliases
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'mwh' FROM units u WHERE u.unit_code = 'MWh' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'MWH' FROM units u WHERE u.unit_code = 'MWh' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Add GWh aliases
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'gwh' FROM units u WHERE u.unit_code = 'GWh' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'GWH' FROM units u WHERE u.unit_code = 'GWh' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Add kg alias
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'KG' FROM units u WHERE u.unit_code = 'kg' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Add t aliases
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'T' FROM units u WHERE u.unit_code = 't' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'tonne' FROM units u WHERE u.unit_code = 't' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'ton' FROM units u WHERE u.unit_code = 't' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Add L aliases
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'l' FROM units u WHERE u.unit_code = 'L' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'litre' FROM units u WHERE u.unit_code = 'L' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        INSERT INTO unit_aliases (unit_id, alias)
        SELECT u.unit_id, 'liter' FROM units u WHERE u.unit_code = 'L' AND u.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
    END IF;
END $$;

COMMIT;