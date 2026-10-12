DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'emission_calculations' AND column_name = 'state'
    ) THEN
        ALTER TABLE emission_calculations ADD COLUMN state VARCHAR(20) DEFAULT 'SUCCESS';
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_emission_calculations_state ON emission_calculations(state);
CREATE INDEX IF NOT EXISTS idx_emission_calculations_calc_hash ON emission_calculations(calculation_hash);
CREATE INDEX IF NOT EXISTS idx_emission_calculations_input_hash ON emission_calculations(input_hash);