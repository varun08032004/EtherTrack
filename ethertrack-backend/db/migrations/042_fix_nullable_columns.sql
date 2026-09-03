-- 042_fix_nullable_columns.sql
-- Make calculation fields nullable for REQUESTED state

ALTER TABLE emission_calculations
    ALTER COLUMN factor_code DROP NOT NULL,
    ALTER COLUMN factor_value DROP NOT NULL,
    ALTER COLUMN unit_numerator DROP NOT NULL,
    ALTER COLUMN unit_denominator DROP NOT NULL,
    ALTER COLUMN co2e DROP NOT NULL,
    ALTER COLUMN ghg_scope DROP NOT NULL,
    ALTER COLUMN category_code DROP NOT NULL,
    ALTER COLUMN methodology_template DROP NOT NULL,
    ALTER COLUMN quantity DROP NOT NULL,
    ALTER COLUMN unit DROP NOT NULL,
    ALTER COLUMN date DROP NOT NULL,
    ALTER COLUMN user_id DROP NOT NULL;

-- Also make the new columns nullable
ALTER TABLE emission_calculations
    ALTER COLUMN factor_version_id DROP NOT NULL,
    ALTER COLUMN methodology_version_id DROP NOT NULL,
    ALTER COLUMN engine_version DROP NOT NULL;

COMMIT;