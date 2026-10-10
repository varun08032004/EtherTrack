import { safeQuery, withTransaction } from '../db/pool.js';
import { Decimal } from 'decimal.js';
import { randomUUID } from 'crypto';

export interface LedgerPostingInput {
    calculationId: string;
    organizationId: string;
    facilityId?: string;
    sourceType: 'MANUAL' | 'CSV' | 'EXCEL' | 'AI' | 'ERP' | 'API';
    sourceJobId?: string;
    sourceRowNumber?: number;
    reportingPeriodId?: string;
    activityDate: string;
    ghgScope: 1 | 2 | 3;
    scope3Category?: string;
    canonicalActivityType: string;
    emissionCategory: string;
    geography?: string;
    originalQuantity: Decimal;
    originalUnit: string;
    normalizedQuantity: Decimal;
    normalizedUnit: string;
    unitConversion?: Record<string, any>;
    factorId: string;
    factorVersionId: string;
    factorCode: string;
    factorValue: Decimal;
    factorUnitNumerator: string;
    factorUnitDenominator: string;
    factorGeography: string;
    factorMethodology: string;
    factorEffectiveFrom: string;
    factorSource: string;
    factorGwpBasis?: string;
    factorUncertaintyPct?: Decimal;
    calculationMethod: string;
    engineVersion: string;
    formulaId?: string;
    formulaVersion?: string;
    co2e: Decimal;
    ghgGas?: string;
    co2eBasis?: string;
    uncertaintyPct?: Decimal;
    gasBreakdown?: Record<string, any>;
    allocationMethod?: string;
    allocationFactor?: Decimal;
    allocationBasis?: string;
    calculationHash: string;
    inputHash: string;
    provenanceHash?: string;
    calculationDetails: Record<string, any>;
    state: string;
    postedAt: string;
    postedBy: string | null;
}

export interface LedgerPostingResult {
    ledgerId: string;
    status: string;
}

export class GHGLedgerService {
    /**
     * Post a successful calculation to the GHG Ledger
     * This is the single authoritative entry point for ledger postings
     */
    static async postCalculation(input: LedgerPostingInput): Promise<LedgerPostingResult> {
        const ledgerId = randomUUID();
        
        await safeQuery(
            `INSERT INTO ghg_ledger (
                ledger_id, calculation_id, organization_id, facility_id,
                source_type, source_job_id, source_row_number, reporting_period_id,
                activity_date, ghg_scope, scope_3_category, canonical_activity_type,
                emission_category, geography,
                original_quantity, original_unit, normalized_quantity, normalized_unit,
                unit_conversion, factor_id, factor_version_id, factor_code, factor_value,
                factor_unit_numerator, factor_unit_denominator, factor_geography,
                factor_methodology, factor_effective_from, factor_source,
                factor_gwp_basis, factor_uncertainty_pct,
                calculation_method, engine_version, formula_id, formula_version,
                co2e, ghg_gas, co2e_basis, uncertainty_pct, gas_breakdown,
                allocation_method, allocation_factor, allocation_basis,
                calculation_hash, input_hash, provenance_hash, calculation_details,
                state, posted_at, posted_by
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
                $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29,
                $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, $42, $43,
                $44, $45, $46, $47, $48, $49, $50
            ) RETURNING ledger_id`,
            [
                ledgerId,                                     // $1 ledger_id
                input.calculationId,                          // $2 calculation_id
                input.organizationId,                         // $3 organization_id
                input.facilityId ?? null,                     // $4 facility_id
                input.sourceType,                             // $5 source_type
                input.sourceJobId ?? null,                    // $6 source_job_id
                input.sourceRowNumber ?? null,                // $7 source_row_number
                input.reportingPeriodId ?? null,              // $8 reporting_period_id
                input.activityDate,                           // $9 activity_date
                input.ghgScope,                               // $10 ghg_scope
                input.scope3Category ?? null,                 // $11 scope_3_category
                input.canonicalActivityType,                  // $12 canonical_activity_type
                input.emissionCategory,                       // $13 emission_category
                input.geography ?? 'GLOBAL',                  // $14 geography
                input.originalQuantity.toString(),            // $15 original_quantity
                input.originalUnit,                           // $16 original_unit
                input.normalizedQuantity.toString(),          // $17 normalized_quantity
                input.normalizedUnit,                         // $18 normalized_unit
                input.unitConversion ? JSON.stringify(input.unitConversion) : null, // $19 unit_conversion
                input.factorId,                               // $20 factor_id
                input.factorVersionId,                        // $21 factor_version_id
                input.factorCode,                             // $22 factor_code
                input.factorValue.toString(),                 // $23 factor_value
                input.factorUnitNumerator,                    // $24 factor_unit_numerator
                input.factorUnitDenominator,                  // $25 factor_unit_denominator
                input.factorGeography,                        // $26 factor_geography
                input.factorMethodology,                      // $27 factor_methodology
                input.factorEffectiveFrom,                    // $28 factor_effective_from
                input.factorSource,                           // $29 factor_source
                input.factorGwpBasis ?? 'GWP100',             // $30 factor_gwp_basis
                input.factorUncertaintyPct?.toString() ?? null, // $31 factor_uncertainty_pct
                input.calculationMethod ?? 'ACTIVITY_FACTOR', // $32 calculation_method
                input.engineVersion,                          // $33 engine_version
                input.formulaId ?? null,                      // $34 formula_id
                input.formulaVersion ?? null,                 // $35 formula_version
                input.co2e.toString(),                        // $36 co2e
                input.ghgGas ?? 'CO2',                        // $37 ghg_gas
                input.co2eBasis ?? 'GWP100',                  // $38 co2e_basis
                input.uncertaintyPct?.toString() ?? null,     // $39 uncertainty_pct
                input.gasBreakdown ? JSON.stringify(input.gasBreakdown) : null, // $40 gas_breakdown
                input.allocationMethod ?? null,               // $41 allocation_method
                input.allocationFactor?.toString() ?? null,   // $42 allocation_factor
                input.allocationBasis ?? null,                // $43 allocation_basis
                input.calculationHash,                        // $44 calculation_hash
                input.inputHash,                              // $45 input_hash
                input.provenanceHash ?? null,                 // $46 provenance_hash
                JSON.stringify(input.calculationDetails),     // $47 calculation_details
                input.state ?? 'POSTED',                      // $48 state
                new Date().toISOString(),                     // $49 posted_at
                input.postedBy ?? null                        // $50 posted_by
            ]
        );
        
        return { ledgerId, status: 'POSTED' };
    }

    /**
     * Batch post multiple calculations to the GHG Ledger
     * Uses multi-row INSERT with 50-row batches within single transaction
     */
    static async batchPostCalculations(inputs: LedgerPostingInput[]): Promise<LedgerPostingResult[]> {
        if (inputs.length === 0) return [];

        const BATCH_SIZE = 50;
        const allResults: LedgerPostingResult[] = [];

        const results = await withTransaction(async (client) => {
            for (let i = 0; i < inputs.length; i += BATCH_SIZE) {
                const batch = inputs.slice(i, i + BATCH_SIZE);
                
                const columns = [
                    'ledger_id', 'calculation_id', 'organization_id', 'facility_id',
                    'source_type', 'source_job_id', 'source_row_number', 'reporting_period_id',
                    'activity_date', 'ghg_scope', 'scope_3_category', 'canonical_activity_type',
                    'emission_category', 'geography',
                    'original_quantity', 'original_unit', 'normalized_quantity', 'normalized_unit',
                    'unit_conversion', 'factor_id', 'factor_version_id', 'factor_code', 'factor_value',
                    'factor_unit_numerator', 'factor_unit_denominator', 'factor_geography',
                    'factor_methodology', 'factor_effective_from', 'factor_source',
                    'factor_gwp_basis', 'factor_uncertainty_pct',
                    'calculation_method', 'engine_version', 'formula_id', 'formula_version',
                    'co2e', 'ghg_gas', 'co2e_basis', 'uncertainty_pct', 'gas_breakdown',
                    'allocation_method', 'allocation_factor', 'allocation_basis',
                    'calculation_hash', 'input_hash', 'provenance_hash', 'calculation_details',
                    'state', 'posted_at', 'posted_by'
                ];

                const values: any[] = [];
                const placeholders: string[] = [];
                
                batch.forEach((input, rowIndex) => {
                    const ledgerId = randomUUID();
                    const baseParamIndex = rowIndex * 50;

                    placeholders.push(`(
                      $${baseParamIndex + 1}, $${baseParamIndex + 2}, $${baseParamIndex + 3}, $${baseParamIndex + 4},
                      $${baseParamIndex + 5}, $${baseParamIndex + 6}, $${baseParamIndex + 7}, $${baseParamIndex + 8},
                      $${baseParamIndex + 9}, $${baseParamIndex + 10}, $${baseParamIndex + 11}, $${baseParamIndex + 12}, $${baseParamIndex + 13}, $${baseParamIndex + 14}, $${baseParamIndex + 15},
                      $${baseParamIndex + 16}, $${baseParamIndex + 17}, $${baseParamIndex + 18}, $${baseParamIndex + 19}, $${baseParamIndex + 20}, $${baseParamIndex + 21}, $${baseParamIndex + 22}, $${baseParamIndex + 23}, $${baseParamIndex + 24}, $${baseParamIndex + 25}, $${baseParamIndex + 26}, $${baseParamIndex + 27}, $${baseParamIndex + 28}, $${baseParamIndex + 29},
                      $${baseParamIndex + 30}, $${baseParamIndex + 31}, $${baseParamIndex + 32}, $${baseParamIndex + 33}, $${baseParamIndex + 34}, $${baseParamIndex + 35}, $${baseParamIndex + 36}, $${baseParamIndex + 37}, $${baseParamIndex + 38}, $${baseParamIndex + 39}, $${baseParamIndex + 40}, $${baseParamIndex + 41}, $${baseParamIndex + 42}, $${baseParamIndex + 43},
                      $${baseParamIndex + 44}, $${baseParamIndex + 45}, $${baseParamIndex + 46}, $${baseParamIndex + 47}, $${baseParamIndex + 48}, $${baseParamIndex + 49}, $${baseParamIndex + 50}
                    )`);

                    values.push(
                        ledgerId,                                     // $1 ledger_id
                        input.calculationId,                          // $2 calculation_id
                        input.organizationId,                         // $3 organization_id
                        input.facilityId ?? null,                     // $4 facility_id
                        input.sourceType,                             // $5 source_type
                        input.sourceJobId ?? null,                    // $6 source_job_id
                        input.sourceRowNumber ?? null,                // $7 source_row_number
                        input.reportingPeriodId ?? null,              // $8 reporting_period_id
                        input.activityDate,                           // $9 activity_date
                        input.ghgScope,                               // $10 ghg_scope
                        input.scope3Category ?? null,                 // $11 scope_3_category
                        input.canonicalActivityType,                  // $12 canonical_activity_type
                        input.emissionCategory,                       // $13 emission_category
                        input.geography ?? 'GLOBAL',                  // $14 geography
                        input.originalQuantity.toString(),            // $15 original_quantity
                        input.originalUnit,                           // $16 original_unit
                        input.normalizedQuantity.toString(),          // $17 normalized_quantity
                        input.normalizedUnit,                         // $18 normalized_unit
                        input.unitConversion ? JSON.stringify(input.unitConversion) : null, // $19 unit_conversion
                        input.factorId,                               // $20 factor_id
                        input.factorVersionId,                        // $21 factor_version_id
                        input.factorCode,                             // $22 factor_code
                        input.factorValue.toString(),                 // $23 factor_value
                        input.factorUnitNumerator,                    // $24 factor_unit_numerator
                        input.factorUnitDenominator,                  // $25 factor_unit_denominator
                        input.factorGeography,                        // $26 factor_geography
                        input.factorMethodology,                      // $27 factor_methodology
                        input.factorEffectiveFrom,                    // $28 factor_effective_from
                        input.factorSource,                           // $29 factor_source
                        input.factorGwpBasis ?? 'GWP100',             // $30 factor_gwp_basis
                        input.factorUncertaintyPct?.toString() ?? null, // $31 factor_uncertainty_pct
                        input.calculationMethod ?? 'ACTIVITY_FACTOR', // $32 calculation_method
                        input.engineVersion,                          // $33 engine_version
                        input.formulaId ?? null,                      // $34 formula_id
                        input.formulaVersion ?? null,                 // $35 formula_version
                        input.co2e.toString(),                        // $36 co2e
                        input.ghgGas ?? 'CO2',                        // $37 ghg_gas
                        input.co2eBasis ?? 'GWP100',                  // $38 co2e_basis
                        input.uncertaintyPct?.toString() ?? null,     // $39 uncertainty_pct
                        input.gasBreakdown ? JSON.stringify(input.gasBreakdown) : null, // $40 gas_breakdown
                        input.allocationMethod ?? null,               // $41 allocation_method
                        input.allocationFactor?.toString() ?? null,   // $42 allocation_factor
                        input.allocationBasis ?? null,                // $43 allocation_basis
                        input.calculationHash,                        // $44 calculation_hash
                        input.inputHash,                              // $45 input_hash
                        input.provenanceHash ?? null,                 // $46 provenance_hash
                        JSON.stringify(input.calculationDetails),     // $47 calculation_details
                        input.state ?? 'POSTED',                      // $48 state
                        new Date().toISOString(),                     // $49 posted_at
                        input.postedBy ?? null                        // $50 posted_by
                    );
                });

                const query = `
                    INSERT INTO ghg_ledger (${columns.join(', ')})
                    VALUES ${placeholders.join(', ')}
                    RETURNING ledger_id, calculation_id
                `;

                const result = await client.query(query, values);
                allResults.push(...result.rows.map(row => ({
                    ledgerId: row.ledger_id,
                    calculationId: row.calculation_id,
                    status: 'POSTED'
                })));
            }

            return allResults;
        });

        return results;
    }

    /**
     * Get aggregated emissions for an organization over a date range
     */
    static async getAggregatedEmissions(
        organizationId: string,
        startDate: string,
        endDate: string
    ): Promise<{
        scope1: Decimal;
        scope2: Decimal;
        scope3: Decimal;
        total: Decimal;
        byCategory: Record<string, Decimal>;
    }> {
        const result = await safeQuery(
            `SELECT ghg_scope, scope_3_category, canonical_activity_type, SUM(co2e) as total_co2e
             FROM ghg_ledger
             WHERE organization_id = $1
               AND activity_date >= $2
               AND activity_date <= $3
               AND state = 'POSTED'
             GROUP BY ghg_scope, scope_3_category, canonical_activity_type`,
            [organizationId, startDate, endDate]
        );

        let scope1 = new Decimal(0);
        let scope2 = new Decimal(0);
        let scope3 = new Decimal(0);
        const byCategory: Record<string, Decimal> = {};

        for (const row of result.rows) {
            const co2e = new Decimal(row.total_co2e);
            const scope = row.ghg_scope;
            const category = row.scope_3_category || row.canonical_activity_type;

            if (scope === 1) scope1 = scope1.plus(row.total_co2e);
            else if (scope === 2) scope2 = scope2.plus(row.total_co2e);
            else if (scope === 3) scope3 = scope3.plus(row.total_co2e);

            byCategory[category] = (byCategory[category] || new Decimal(0)).plus(row.total_co2e);
        }

        return {
            scope1,
            scope2,
            scope3,
            total: scope1.plus(scope2).plus(scope3),
            byCategory
        };
    }
}

export default GHGLedgerService;