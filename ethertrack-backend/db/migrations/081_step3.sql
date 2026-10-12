DROP VIEW IF EXISTS ghg_ledger_reconciliation CASCADE;

CREATE VIEW ghg_ledger_reconciliation AS
SELECT 
    (SELECT COUNT(*) FROM emission_calculations WHERE status = 'SUCCESS') AS calculations_total,
    (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED') AS ledger_entries_total,
    (SELECT COUNT(*) FROM emission_calculations ec 
     WHERE ec.status = 'SUCCESS' 
       AND NOT EXISTS (SELECT 1 FROM ghg_ledger gl WHERE gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED')
    ) AS unposted_calculations,
    (SELECT COUNT(*) FROM ghg_ledger gl 
     WHERE gl.state = 'POSTED' 
       AND NOT EXISTS (SELECT 1 FROM emission_calculations ec WHERE ec.calculation_id = gl.calculation_id AND ec.status = 'SUCCESS')
    ) AS orphaned_ledger_entries,
    (SELECT COUNT(*) - COUNT(DISTINCT calculation_id) FROM ghg_ledger WHERE state = 'POSTED') AS duplicate_ledger_entries,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.co2e IS DISTINCT FROM gl.co2e
    ) AS amount_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.factor_version_id IS DISTINCT FROM gl.factor_version_id
    ) AS factor_version_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.calculation_hash IS DISTINCT FROM gl.calculation_hash
    ) AS hash_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.org_id IS DISTINCT FROM gl.organization_id
        OR ec.date IS DISTINCT FROM gl.activity_date
    ) AS dimension_mismatches,
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND calculation_hash IS NULL) AS missing_calc_hash,
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND input_hash IS NULL) AS missing_input_hash,
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND factor_version_id IS NULL) AS missing_factor_version;