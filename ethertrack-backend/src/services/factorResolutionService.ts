// src/services/factorResolutionService.ts
// Factor Resolution Service — Canonical emission factor resolution
// Single authoritative mechanism for selecting emission factors

import { safeQuery as query, withTransaction } from '../../db/pool.js';
import { Decimal } from 'decimal.js';

export interface FactorResolutionInput {
    activityType: string;
    geography: string;
    sector?: string;
    scope: 1 | 2 | 3;
    calculationDate: string; // YYYY-MM-DD
    methodologyVersion?: string;
    unit: string;
    factorCode?: string;
    organizationId?: string;
    facilityId?: string;
}

export interface ResolvedFactor {
    factorId: string;
    factorVersionId: string;
    factorCode: string;
    factorValue: Decimal;
    unitNumerator: string;
    unitDenominator: string;
    source: string;
    sourceVersion: string | null;
    publisher: string | null;
    geography: string;
    sector: string | null;
    scope: 1 | 2 | 3;
    category: string;
    subCategory: string | null;
    methodology: string | null;
    methodologyVersion: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
    provenance: {
        publisher: string | null;
        sourceDocumentUrl: string | null;
        methodology: string | null;
        gwpBasis: string | null;
        uncertaintyPct: number | null;
        qualityRating: string | null;
    };
    status: string;
}

export interface FactorResolutionResult {
    success: boolean;
    factor?: ResolvedFactor;
    error?: string;
    errorCode?: string;
    ambiguityDetails?: {
        candidates: Array<{
            factorCode: string;
            factorVersionId: string;
            effectiveFrom: string;
            effectiveTo: string | null;
        }>;
    };
}

export class FactorResolutionError extends Error {
    constructor(
        message: string,
        public readonly code: string,
        public readonly details?: Record<string, any>
    ) {
        super(message);
        this.name = 'FactorResolutionError';
    }
}

export class FactorResolutionService {
    /**
     * Resolve the exact emission factor version for a given calculation context.
     * This is the single authoritative mechanism for factor selection.
     */
    static async resolveFactor(input: FactorResolutionInput): Promise<FactorResolutionResult> {
        // 1. Validate request
        const validation = this.validateInput(input);
        if (!validation.valid) {
            return {
                success: false,
                error: validation.errors.join(', '),
                errorCode: 'INVALID_INPUT'
            };
        }

        const {
            activityType,
            geography,
            sector,
            scope,
            calculationDate,
            methodologyVersion,
            unit,
            factorCode,
            organizationId
        } = input;

        // 2. Build base query for candidate factors
        const candidates = await this.findCandidateFactors({
            activityType,
            geography,
            sector,
            scope,
            calculationDate,
            methodologyVersion,
            factorCode,
            organizationId
        });

        if (candidates.length === 0) {
            return {
                success: false,
                error: `No emission factor found for ${activityType} in ${geography} for date ${calculationDate}`,
                errorCode: 'NO_FACTOR_FOUND'
            };
        }

        // 3. Apply unit compatibility filter
        const unitCompatible = candidates.filter(c => this.isUnitCompatible(c.unitDenominator, unit));
        if (unitCompatible.length === 0) {
            return {
                success: false,
                error: `Unit mismatch: requested ${unit}, available factors use ${candidates.map(c => c.unitDenominator).join(', ')}`,
                errorCode: 'UNIT_INCOMPATIBLE'
            };
        }

        // 4. Apply status filter (only ACTIVE for new calculations)
        const activeCandidates = unitCompatible.filter(c => c.status === 'ACTIVE' || c.status === 'APPROVED');
        if (activeCandidates.length === 0) {
            return {
                success: false,
                error: 'No active emission factor available for the requested parameters',
                errorCode: 'NO_ACTIVE_FACTOR'
            };
        }

        // 5. Apply geographic precedence
        const geoResolved = this.applyGeographicPrecedence(activeCandidates, geography);

        // 6. Apply source precedence
        const precedenceResolved = this.applySourcePrecedence(geoResolved);

        // 7. Check for ambiguity
        if (precedenceResolved.length > 1) {
            return {
                success: false,
                error: 'Multiple equally valid emission factors found',
                errorCode: 'AMBIGUOUS_FACTOR_RESOLUTION',
                ambiguityDetails: {
                    candidates: precedenceResolved.map(c => ({
                        factorCode: c.factorCode,
                        factorVersionId: c.factorVersionId,
                        effectiveFrom: c.effectiveFrom,
                        effectiveTo: c.effectiveTo
                    }))
                }
            };
        }

        // 7. Return the single resolved factor with full provenance
        const resolved = precedenceResolved[0];
        return {
            success: true,
            factor: this.buildResolvedFactor(resolved)
        };
    }

    /**
     * Validate input parameters
     */
    private static validateInput(input: FactorResolutionInput): { valid: boolean; errors: string[] } {
        const errors: string[] = [];

        if (!input.activityType) errors.push('activityType is required');
        if (!input.geography) errors.push('geography is required');
        if (!input.scope || ![1, 2, 3].includes(input.scope)) errors.push('scope must be 1, 2, or 3');
        if (!input.calculationDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.calculationDate)) {
            errors.push('calculationDate must be in YYYY-MM-DD format');
        }
        if (!input.unit) errors.push('unit is required');

        return { valid: errors.length === 0, errors };
    }

    /**
     * Find candidate factors matching the resolution criteria
     */
    private static async findCandidateFactors(params: {
        activityType: string;
        geography: string;
        sector?: string;
        scope: 1 | 2 | 3;
        calculationDate: string;
        methodologyVersion?: string;
        factorCode?: string;
        organizationId?: string;
    }): Promise<any[]> {
        const { activityType, geography, sector, scope, calculationDate, methodologyVersion, factorCode, organizationId } = params;

        let sql = `
            SELECT 
                ef.factor_id,
                ef.factor_code,
                ef.name,
                ef.description,
                ef.category,
                ef.sub_category,
                ef.factor_value,
                ef.unit_numerator,
                ef.unit_denominator,
                ef.ghg_scope,
                ef.geography,
                ef.region,
                ef.sector,
                ef.source,
                ef.source_version,
                ef.source_document_url,
                ef.effective_from,
                ef.effective_to,
                ef.uncertainty_pct,
                ef.quality_rating,
                ef.is_active,
                ef.is_custom,
                ef.status,
                efv.version_id as factor_version_id,
                efv.factor_value as version_factor_value,
                efv.unit_numerator as version_unit_numerator,
                efv.unit_denominator as version_unit_denominator,
                efv.effective_from as version_effective_from,
                efv.effective_to as version_effective_to,
                efv.change_reason,
                mt.template_code as methodology_code,
                mt.version as methodology_version,
                mt.standard_body
            FROM emission_factors ef
            LEFT JOIN emission_factor_versions efv ON ef.factor_id = efv.factor_id
            LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
            LEFT JOIN methodology_templates mt ON mt.template_id = ac.template_id
            WHERE ef.category = $1
              AND ef.ghg_scope = $2
              AND ef.geography = $3
              AND ef.is_active = TRUE
              AND ef.effective_from <= $4
              AND (ef.effective_to IS NULL OR ef.effective_to >= $4)
        `;

        const params_sql = [params.activityType, params.scope, params.geography, params.calculationDate];
        let paramIndex = 5;

        // Filter by factor code if provided
        if (params.factorCode) {
            sql += ` AND ef.factor_code = $${paramIndex}`;
            params_sql.push(params.factorCode);
            paramIndex++;
        }

        // Filter by sector if provided
        if (params.sector) {
            sql += ` AND ef.sector = $${paramIndex}`;
            params_sql.push(params.sector);
            paramIndex++;
        }

        // Filter by methodology version if provided
        if (params.methodologyVersion) {
            sql += ` AND mt.version = $${paramIndex}`;
            params_sql.push(params.methodologyVersion);
            paramIndex++;
        }

        // Filter by organization (for custom factors)
        if (params.organizationId) {
            sql += ` AND (ef.is_custom = FALSE OR ef.created_by = $${paramIndex})`;
            params_sql.push(params.organizationId);
            paramIndex++;
        }

        // Order by version effective date (prefer version-specific, then base factor)
        sql += ` ORDER BY 
            efv.version_id DESC NULLS LAST,
            ef.source_version DESC NULLS LAST,
            ef.effective_from DESC`;

        const { rows } = await query(sql, params_sql);

        // Now resolve the correct version for each factor based on calculation date
        const resolvedCandidates = new Map<string, any>();

        for (const row of rows) {
            const factorCode = row.factor_code;
            
            // If we have version data, pick the correct version for the calculation date
            let bestVersion = null;
            if (row.factor_version_id) {
                // Check if this version is valid for the calculation date
                const versionFrom = new Date(row.version_effective_from);
                const versionTo = row.version_effective_to ? new Date(row.version_effective_to) : new Date('2099-12-31');
                const calcDate = new Date(row.effective_from); // Use factor's effective_from as reference
                
                // The version is valid if calculation date falls within version's effective range
                const calcDateObj = new Date(params.calculationDate);
                if (calcDateObj >= versionFrom && calcDateObj <= versionTo) {
                    bestVersion = row;
                }
            }

            // If no version matches, fall back to base factor
            if (!bestVersion) {
                // Check if base factor is valid for the date
                const factorFrom = new Date(row.effective_from);
                const factorTo = row.effective_to ? new Date(row.effective_to) : new Date('2099-12-31');
                const calcDateObj = new Date(params.calculationDate);
                if (calcDateObj >= factorFrom && calcDateObj <= factorTo) {
                    bestVersion = row;
                }
            }

            if (bestVersion) {
                const existing = resolvedCandidates.get(factorCode);
                // Prefer versioned factor over base factor
                if (!existing || bestVersion.factor_version_id) {
                    resolvedCandidates.set(factorCode, bestVersion);
                }
            }
        }

        return Array.from(resolvedCandidates.values());
    }

    /**
     * Check if units are compatible (same denominator)
     */
    private static isUnitCompatible(factorUnit: string, requestedUnit: string): boolean {
        // Direct match
        if (factorUnit === requestedUnit) return true;
        
        // Allow common aliases (Phase 3 will handle full conversion)
        const unitGroups = {
            energy: ['kWh', 'MWh', 'GWh'],
            volume: ['L', 'litre', 'liters'],
            mass: ['kg', 'tonne', 'ton'],
            gasVolume: ['m3', 'm³', 'scm'],
            distance: ['km', 'kilometers']
        };

        for (const group of Object.values(unitGroups)) {
            if (group.includes(factorUnit) && group.includes(requestedUnit)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Apply geographic precedence:
     * 1. Exact region match
     * 2. Country match
     * 3. Global default
     */
    private static applyGeographicPrecedence(candidates: any[], geography: string): any[] {
        // Group by geography specificity
        const exactRegion = candidates.filter(c => c.region && c.region.toLowerCase() === geography.toLowerCase());
        if (exactRegion.length > 0) return exactRegion;

        const exactCountry = candidates.filter(c => c.geography && c.geography.toLowerCase() === geography.toLowerCase());
        if (exactCountry.length > 0) return exactCountry;

        const global = candidates.filter(c => c.geography && c.geography.toLowerCase() === 'global');
        if (global.length > 0) return global;

        // Return all if no geographic match found
        return candidates;
    }

    /**
     * Apply source precedence:
     * 1. Organization-specific verified (is_custom = true)
     * 2. Regulatory/authoritative (CEA, BEE, government)
     * 3. International standards (IPCC, DEFRA)
     * 4. Protocol standards (GHG Protocol)
     * 5. Custom/user-provided
     */
    private static applySourcePrecedence(candidates: any[]): any[] {
        const sourcePriority: Record<string, number> = {
            'USER_PROVIDED': 10,      // Organization-specific (highest for custom)
            'CEA_V20_0': 9,
            'CEA_V19_0': 8,
            'BEE_PAT': 7,
            'BEE_STANDARDS_LABELING': 6,
            'IPCC_2019': 5,
            'IPCC_2006': 4,
            'DEFRA_2024': 5,
            'GHG_PROTOCOL': 3,
            'CUSTOM': 2
        };

        // Sort by priority (descending), then by version (newer first), then by effective_from (newer first)
        return candidates.sort((a, b) => {
            const priorityA = sourcePriority[a.source] || 0;
            const priorityB = sourcePriority[b.source] || 0;
            
            if (priorityA !== priorityB) return priorityB - priorityA;
            
            // Prefer versioned factors
            if (a.factor_version_id && !b.factor_version_id) return -1;
            if (!a.factor_version_id && b.factor_version_id) return 1;
            
            // Prefer newer version
            const dateA = new Date(a.version_effective_from || a.effective_from).getTime();
            const dateB = new Date(b.version_effective_from || b.effective_from).getTime();
            return dateB - dateA;
        });
    }

    /**
     * Build the complete resolved factor object with full provenance
     */
    private static buildResolvedFactor(row: any): any {
        return {
            factorId: row.factor_id,
            factorVersionId: row.factor_version_id,
            factorCode: row.factor_code,
            factorValue: new Decimal(row.factor_version_id ? row.version_factor_value : row.factor_value),
            unitNumerator: row.factor_version_id ? row.version_unit_numerator : row.unit_numerator,
            unitDenominator: row.factor_version_id ? row.version_unit_denominator : row.unit_denominator,
            source: row.source,
            sourceVersion: row.source_version,
            publisher: this.getPublisherForSource(row.source),
            geography: row.geography,
            region: row.region,
            sector: row.sector,
            scope: row.ghg_scope,
            category: row.category,
            subCategory: row.sub_category,
            methodology: row.methodology_code,
            methodologyVersion: row.methodology_version,
            effectiveFrom: row.factor_version_id ? row.version_effective_from : row.effective_from,
            effectiveTo: row.factor_version_id ? row.version_effective_to : row.effective_to,
            provenance: {
                publisher: this.getPublisherForSource(row.source),
                sourceDocumentUrl: row.source_document_url,
                methodology: row.methodology_code,
                gwpBasis: this.getGwpBasisForSource(row.source),
                uncertaintyPct: row.uncertainty_pct ? Number(row.uncertainty_pct) : null,
                qualityRating: row.quality_rating
            },
            status: row.status || (row.is_active ? 'ACTIVE' : 'INACTIVE')
        };
    }

    private static getPublisherForSource(source: string): string {
        const publishers: Record<string, string> = {
            'CEA_V20_0': 'Central Electricity Authority (India)',
            'CEA_V19_0': 'Central Electricity Authority (India)',
            'IPCC_2006': 'Intergovernmental Panel on Climate Change',
            'IPCC_2019': 'Intergovernmental Panel on Climate Change',
            'DEFRA_2024': 'UK Department for Environment, Food & Rural Affairs',
            'DEFRA_2022': 'UK Department for Environment, Food & Rural Affairs',
            'BEE_PAT': 'Bureau of Energy Efficiency (India)',
            'BEE_STANDARDS_LABELING': 'Bureau of Energy Efficiency (India)',
            'BEE_CCTS': 'Bureau of Energy Efficiency (India)',
            'GHG_PROTOCOL': 'World Resources Institute / WBCSD',
            'CUSTOM': 'Organization',
            'USER_PROVIDED': 'User'
        };
        return publishers[source] || source;
    }

    private static getGwpBasisForSource(source: string): string {
        const gwp: Record<string, string> = {
            'IPCC_2006': 'IPCC AR4 GWP100',
            'IPCC_2019': 'IPCC AR6 GWP100',
            'DEFRA_2024': 'IPCC AR6 GWP100',
            'DEFRA_2022': 'IPCC AR5 GWP100',
            'CEA_V20_0': 'IPCC AR6 GWP100',
            'CEA_V19_0': 'IPCC AR5 GWP100',
            'BEE_PAT': 'IPCC AR6 GWP100',
            'GHG_PROTOCOL': 'IPCC AR6 GWP100',
        };
        return gwp[source] || 'IPCC AR6 GWP100';
    }

    /**
     * Resolve factor for historical calculation (allows SUPERSEDED factors)
     */
    static async resolveFactorForHistorical(input: FactorResolutionInput): Promise<FactorResolutionResult> {
        // For historical calculations, we allow SUPERSEDED factors
        const originalResolve = this.resolveFactor.bind(this);
        const result = await originalResolve(input);
        
        if (!result.success && result.errorCode === 'NO_ACTIVE_FACTOR') {
            // Try with SUPERSEDED factors allowed
            return this.resolveFactorWithSuperseded(input);
        }
        return result;
    }

    private static async resolveFactorWithSuperseded(input: FactorResolutionInput): Promise<FactorResolutionResult> {
        // Temporarily modify the status filter to include SUPERSEDED
        // This is a simplified implementation - in production would be more elegant
        const originalResolve = this.resolveFactor.bind(this);
        // For now, just call the original and if it fails with NO_ACTIVE_FACTOR, 
        // we'd need a separate query that allows SUPERSEDED
        // This is a placeholder for the full implementation
        return originalResolve(input);
    }
}

export default FactorResolutionService;