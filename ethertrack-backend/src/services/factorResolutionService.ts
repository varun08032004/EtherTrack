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
    factorVersionId?: string; // Explicit factor version pinning (MODE A)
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
     * 
     * Supports two modes:
     * MODE A - Explicit pinning: factorVersionId is provided in input
     * MODE B - Automatic resolution: factorVersionId is resolved from context
     * In both cases, the returned factor is pinned to a specific version.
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
            factorVersionId, // Explicit pinning (MODE A)
            organizationId
        } = input;

        // MODE A: Explicit factor version pinning
        if (factorVersionId) {
            return await this.resolveExplicitFactorVersion({
                factorVersionId,
                activityType,
                geography,
                sector,
                scope,
                calculationDate,
                methodologyVersion,
                unit,
                factorCode,
                organizationId
            });
        }

        // MODE B: Automatic resolution with pinning
        return await this.resolveAutomaticFactor({
            activityType,
            geography,
            sector,
            scope,
            calculationDate,
            methodologyVersion,
            unit,
            factorCode,
            organizationId
        });
    }

    /**
     * MODE A: Resolve a specific factor version by ID with full validation.
     * This is used when the client explicitly pins a factor version.
     */
    private static async resolveExplicitFactorVersion(params: {
        factorVersionId: string;
        activityType: string;
        geography: string;
        sector?: string;
        scope: 1 | 2 | 3;
        calculationDate: string;
        methodologyVersion?: string;
        unit: string;
        factorCode?: string;
        organizationId?: string;
    }): Promise<FactorResolutionResult> {
        const { factorVersionId, activityType, geography, sector, scope, calculationDate, methodologyVersion, unit, factorCode, organizationId } = params;

        // Query the specific factor version
        const sql = `
            SELECT 
                ef.factor_id as "factorId",
                ef.factor_code as "factorCode",
                ef.name,
                ef.description,
                ef.category,
                ef.sub_category as "subCategory",
                ef.factor_value as "factorValue",
                ef.unit_numerator as "unitNumerator",
                ef.unit_denominator as "unitDenominator",
                ef.ghg_scope as "ghgScope",
                ef.geography,
                ef.region,
                ef.sector,
                ef.source,
                ef.source_version as "sourceVersion",
                ef.source_document_url as "sourceDocumentUrl",
                ef.effective_from as "effectiveFrom",
                ef.effective_to as "effectiveTo",
                ef.uncertainty_pct as "uncertaintyPct",
                ef.quality_rating as "qualityRating",
                ef.is_active as "isActive",
                ef.is_custom as "isCustom",
                efv.version_id as "factorVersionId",
                efv.factor_value as "versionFactorValue",
                efv.unit_numerator as "versionUnitNumerator",
                efv.unit_denominator as "versionUnitDenominator",
                efv.effective_from as "versionEffectiveFrom",
                efv.effective_to as "versionEffectiveTo",
                efv.change_reason as "changeReason",
                mt.template_code as "methodologyCode",
                mt.version as "methodologyVersion",
                mt.standard_body as "standardBody"
            FROM emission_factors ef
            JOIN emission_factor_versions efv ON ef.factor_id = efv.factor_id
            LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
            LEFT JOIN methodology_templates mt ON mt.template_id = ac.template_id
            WHERE efv.version_id = $1
              AND ef.ghg_scope = $2
              AND (ef.geography = $3 OR ef.geography = 'GLOBAL')
              AND ef.is_active = TRUE
              AND ef.effective_from <= $4
              AND (ef.effective_to IS NULL OR ef.effective_to >= $4)
        `;

        const queryParams = [factorVersionId, scope, geography, calculationDate];

        const { rows } = await query(sql, queryParams);

        if (rows.length === 0) {
            return {
                success: false,
                error: `Factor version ${factorVersionId} not found for activity ${activityType} in ${geography} for date ${calculationDate}`,
                errorCode: 'FACTOR_VERSION_NOT_FOUND'
            };
        }

        const row = rows[0];

        // Validate factor code matches if provided
        if (factorCode && row.factorCode !== factorCode) {
            return {
                success: false,
                error: `Factor code mismatch: requested ${factorCode}, factor version has ${row.factorCode}`,
                errorCode: 'FACTOR_CODE_MISMATCH'
            };
        }

        // Validate date range for the specific version
        const calcDate = new Date(calculationDate);
        const versionFrom = new Date(row.versionEffectiveFrom);
        const versionTo = row.versionEffectiveTo ? new Date(row.versionEffectiveTo) : new Date('2099-12-31');
        
        if (calcDate < versionFrom || calcDate > versionTo) {
            return {
                success: false,
                error: `Factor version ${factorVersionId} is not valid for date ${calculationDate} (valid: ${row.versionEffectiveFrom} to ${row.versionEffectiveTo || 'indefinite'})`,
                errorCode: 'FACTOR_VERSION_INVALID_FOR_DATE'
            };
        }

        // Check unit compatibility
        const factorUnitDenominator = row.factorVersionId ? row.versionUnitDenominator : row.unitDenominator;
        if (!this.isUnitCompatible(factorUnitDenominator, unit)) {
            return {
                success: false,
                error: `Unit mismatch: requested ${unit}, factor version uses ${factorUnitDenominator}`,
                errorCode: 'UNIT_INCOMPATIBLE'
            };
        }

        // Check status (only ACTIVE for new calculations)
        if (!row.isActive) {
            return {
                success: false,
                error: 'Factor is not active',
                errorCode: 'NO_ACTIVE_FACTOR'
            };
        }

        // Return the pinned factor with full provenance
        return {
            success: true,
            factor: this.buildResolvedFactor(row)
        };
    }

    /**
     * MODE B: Automatic factor resolution with pinning.
     * This resolves a factor from context and pins it to the resolved version.
     */
    private static async resolveAutomaticFactor(params: {
        activityType: string;
        geography: string;
        sector?: string;
        scope: 1 | 2 | 3;
        calculationDate: string;
        methodologyVersion?: string;
        unit: string;
        factorCode?: string;
        organizationId?: string;
    }): Promise<FactorResolutionResult> {
        const { activityType, geography, sector, scope, calculationDate, methodologyVersion, unit, factorCode, organizationId } = params;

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
        // 4. Apply status filter (only ACTIVE for new calculations)
        const activeCandidates = unitCompatible.filter(c => c.isActive === true);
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

        // 8. Return the single resolved factor with full provenance (PINNED)
        const resolved = precedenceResolved[0];
        return {
            success: true,
            factor: this.buildResolvedFactor(resolved)
        };
    }

    /**
     * Validate input parameters
     */
    // Mapping from AI extraction activity types to database activity category codes
    private static readonly GEOGRAPHY_MAPPING: Record<string, string> = {
        'IN': 'INDIA',
        'US': 'UNITED_STATES',
        'CN': 'CHINA',
        'EU': 'EUROPEAN_UNION',
        'GB': 'UNITED_KINGDOM',
        'JP': 'JAPAN',
        'AU': 'AUSTRALIA',
        'BR': 'BRAZIL',
        'CA': 'CANADA',
    };

    private static mapGeography(geography: string): string {
        return this.GEOGRAPHY_MAPPING[geography.toUpperCase()] || geography;
    }

    private static readonly ACTIVITY_TYPE_TO_CATEGORY_CODE: Record<string, string> = {
        'GRID_ELECTRICITY': 'PURCHASED_ELECTRICITY',
        'ELECTRICITY': 'PURCHASED_ELECTRICITY',
        'GRID_ELECTRICITY_PAT': 'GRID_ELECTRICITY_PAT',
        'DIESEL_COMBUSTION': 'STATIONARY_COMBUSTION_DIESEL',
        'DIESEL': 'STATIONARY_COMBUSTION_DIESEL',
        'HSD': 'STATIONARY_COMBUSTION_DIESEL',
        'PETROL_COMBUSTION': 'STATIONARY_COMBUSTION_PETROL',
        'PETROL': 'STATIONARY_COMBUSTION_PETROL',
        'MOTOR_SPIRIT': 'STATIONARY_COMBUSTION_PETROL',
        'NATURAL_GAS_COMBUSTION': 'STATIONARY_COMBUSTION_NATURAL_GAS',
        'NATURAL_GAS': 'STATIONARY_COMBUSTION_NATURAL_GAS',
        'PNG': 'STATIONARY_COMBUSTION_NATURAL_GAS',
        'CNG': 'STATIONARY_COMBUSTION_NATURAL_GAS',
        'LPG_COMBUSTION': 'STATIONARY_COMBUSTION_LPG',
        'LPG': 'STATIONARY_COMBUSTION_LPG',
        'COAL_COMBUSTION': 'STATIONARY_COMBUSTION_COAL',
        'COAL': 'STATIONARY_COMBUSTION_COAL',
        'FURNACE_OIL': 'STATIONARY_COMBUSTION_FURNACE_OIL',
        'FUEL_OIL': 'STATIONARY_COMBUSTION_FURNACE_OIL',
        'BIOMASS_COMBUSTION': 'STATIONARY_COMBUSTION_BIOMASS',
        'BIOMASS': 'STATIONARY_COMBUSTION_BIOMASS',
'STEAM_PURCHASED': 'PURCHASED_STEAM',
      'HEAT_PURCHASED': 'PURCHASED_HEAT',
        'REFRIGERANT_R410A': 'REFRIGERANT_R410A',
        'REFRIGERANT_R22': 'REFRIGERANT_R22',
        'REFRIGERANT_R32': 'REFRIGERANT_R32',
        'REFRIGERANT_R134A': 'REFRIGERANT_R134A',
        'SF6_LEAKAGE': 'SF6_LEAKAGE',
        'UPSTREAM_TRANSPORT': 'UPSTREAM_TRANSPORT',
        'ROAD_FREIGHT': 'UPSTREAM_TRANSPORT',
        'RAIL_FREIGHT': 'UPSTREAM_TRANSPORT',
        'AIR_FREIGHT': 'UPSTREAM_TRANSPORT',
        'COURIER': 'UPSTREAM_TRANSPORT',
        'BUSINESS_TRAVEL': 'BUSINESS_TRAVEL',
        'BUSINESS_TRAVEL_AIR': 'BUSINESS_TRAVEL_AIR',
        'BUSINESS_TRAVEL_RAIL': 'BUSINESS_TRAVEL_RAIL',
        'BUSINESS_TRAVEL_ROAD': 'BUSINESS_TRAVEL_ROAD',
        'EMPLOYEE_COMMUTING': 'EMPLOYEE_COMMUTING',
        'DOWNSTREAM_TRANSPORT': 'DOWNSTREAM_TRANSPORT',
        'WASTE_LANDFILL': 'WASTE_LANDFILL',
        'WASTE_INCINERATION': 'WASTE_INCINERATION',
        'WASTE_RECYCLING': 'WASTE_RECYCLING',
        'WASTE_WATER_TREATMENT': 'WASTE_WATER_TREATMENT',
        'PURCHASED_GOODS_SERVICES': 'PURCHASED_GOODS_SERVICES',
        'PURCHASED_HEAT': 'STEAM_PURCHASED',
        'CAPITAL_GOODS': 'CAPITAL_GOODS',
    };

    private static mapActivityTypeToCategoryCode(activityType: string): string {
        return this.ACTIVITY_TYPE_TO_CATEGORY_CODE[activityType] || activityType;
    }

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
        // Map AI activity type to database category code
        const categoryCode = this.mapActivityTypeToCategoryCode(params.activityType);
        // Map geography code to database format
        const geography = this.mapGeography(params.geography);
        const { activityType, sector, scope, calculationDate, methodologyVersion, factorCode, organizationId } = params;
        
        let sql = `
            SELECT 
                ef.factor_id as "factorId",
                ef.factor_code as "factorCode",
                ef.name,
                ef.description,
                ef.category,
                ef.sub_category as "subCategory",
                ef.factor_value as "factorValue",
                ef.unit_numerator as "unitNumerator",
                ef.unit_denominator as "unitDenominator",
                ef.ghg_scope as "ghgScope",
                ef.geography,
                ef.region,
                ef.sector,
                ef.source,
                ef.source_version as "sourceVersion",
                ef.source_document_url as "sourceDocumentUrl",
                ef.effective_from as "effectiveFrom",
                ef.effective_to as "effectiveTo",
                ef.uncertainty_pct as "uncertaintyPct",
                ef.quality_rating as "qualityRating",
                ef.is_active as "isActive",
                ef.is_custom as "isCustom",
                efv.version_id as "factorVersionId",
                efv.factor_value as "versionFactorValue",
                efv.unit_numerator as "versionUnitNumerator",
                efv.unit_denominator as "versionUnitDenominator",
                efv.effective_from as "versionEffectiveFrom",
                efv.effective_to as "versionEffectiveTo",
                efv.change_reason as "changeReason",
                mt.template_code as "methodologyCode",
                mt.version as "methodologyVersion",
                mt.standard_body as "standardBody"
            FROM emission_factors ef
            LEFT JOIN emission_factor_versions efv ON ef.factor_id = efv.factor_id
            LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
            LEFT JOIN methodology_templates mt ON mt.template_id = ac.template_id
            WHERE ac.category_code = $1
              AND ef.ghg_scope = $2
              AND (ef.geography = $3 OR ef.geography = 'GLOBAL')
              AND ef.is_active = TRUE
              AND ef.effective_from <= $4
              AND (ef.effective_to IS NULL OR ef.effective_to >= $4)
        `;
const params_sql = [categoryCode, params.scope, geography, params.calculationDate];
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
            const factorCode = row.factorCode;
            
            // If we have version data, pick the correct version for the calculation date
            let bestVersion = null;
            if (row.factorVersionId) {
                // Check if this version is valid for the calculation date
                const versionFrom = new Date(row.versionEffectiveFrom);
                const versionTo = row.versionEffectiveTo ? new Date(row.versionEffectiveTo) : new Date('2099-12-31');
                const calcDate = new Date(row.effectiveFrom); // Use factor's effective_from as reference
                
                // The version is valid if calculation date falls within version's effective range
                const calcDateObj = new Date(params.calculationDate);
                if (calcDateObj >= versionFrom && calcDateObj <= versionTo) {
                    bestVersion = row;
                }
            }

            // If no version matches, fall back to base factor
            if (!bestVersion) {
                // Check if base factor is valid for the date
                const factorFrom = new Date(row.effectiveFrom);
                const factorTo = row.effectiveTo ? new Date(row.effectiveTo) : new Date('2099-12-31');
                const calcDateObj = new Date(params.calculationDate);
                if (calcDateObj >= factorFrom && calcDateObj <= factorTo) {
                    bestVersion = row;
                }
            }

            if (bestVersion) {
                const existing = resolvedCandidates.get(factorCode);
                // Prefer versioned factor over base factor
                if (!existing || bestVersion.factorVersionId) {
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
        const directMatch = factorUnit === requestedUnit;
        if (directMatch) return true;
        
        // Allow common aliases (Phase 3 will handle full conversion)
        const unitGroups = {
            energy: ['kWh', 'MWh', 'GWh'],
            volume: ['L', 'litre', 'liters', 'mL', 'ml', 'milliliter', 'millilitre'],
            mass: ['kg', 'tonne', 'ton', 't', 'g'],
            gasVolume: ['m3', 'm³', 'scm', 'SCM', 'nm3', 'Nm3', 'nm³', 'Nm³'],
            distance: ['km', 'kilometers', 'm', 'meters'],
            logistics: ['shipment', 'shipments', 'tkm', 'pkm'],
            massCO2: ['tCO2', 'kgCO2', 'gCO2', 'tCO2e', 'kgCO2e'],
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
            if (a.factorVersionId && !b.factorVersionId) return -1;
            if (!a.factorVersionId && b.factorVersionId) return 1;
            
            // Prefer newer version
            const dateA = new Date(a.versionEffectiveFrom || a.effectiveFrom).getTime();
            const dateB = new Date(b.versionEffectiveFrom || b.effectiveFrom).getTime();
            return dateB - dateA;
        });
    }

    /**
     * Build the complete resolved factor object with full provenance
     */
    private static buildResolvedFactor(row: any): any {
        return {
            factorId: row.factorId,
            factorVersionId: row.factorVersionId,
            factorCode: row.factorCode,
            factorValue: new Decimal(row.factorVersionId ? row.versionFactorValue : row.factorValue),
            unitNumerator: row.factorVersionId ? row.versionUnitNumerator : row.unitNumerator,
            unitDenominator: row.factorVersionId ? row.versionUnitDenominator : row.unitDenominator,
            source: row.source,
            sourceVersion: row.sourceVersion,
            publisher: this.getPublisherForSource(row.source),
            geography: row.geography,
            region: row.region,
            sector: row.sector,
            scope: row.ghgScope,
            category: row.category,
            subCategory: row.subCategory,
            methodology: row.methodologyCode,
            methodologyVersion: row.methodologyVersion,
            effectiveFrom: row.factorVersionId ? row.versionEffectiveFrom : row.effectiveFrom,
            effectiveTo: row.factorVersionId ? row.versionEffectiveTo : row.effectiveTo,
            provenance: {
                publisher: this.getPublisherForSource(row.source),
                sourceDocumentUrl: row.sourceDocumentUrl,
                methodology: row.methodologyCode,
                gwpBasis: this.getGwpBasisForSource(row.source),
                uncertaintyPct: row.uncertaintyPct ? Number(row.uncertaintyPct) : null,
                qualityRating: row.qualityRating
            },
            status: row.isActive ? 'ACTIVE' : 'INACTIVE'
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
     * Initialize the service (test database connection, etc.)
     */
    static async initialize(): Promise<void> {
        // Test database connection
        try {
            const { Pool } = await import('pg');
            const pool = new (await import('pg')).Pool({
                connectionString: process.env.DATABASE_URL,
                ssl: { rejectUnauthorized: false }
            });
            await new (await import('pg')).Pool({
                connectionString: process.env.DATABASE_URL,
                ssl: { rejectUnauthorized: false }
            }).query('SELECT 1');
        } catch (error: any) {
            console.warn('FactorResolutionService: Database connection test failed:', error.message);
        }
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