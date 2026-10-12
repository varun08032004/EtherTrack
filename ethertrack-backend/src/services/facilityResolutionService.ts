import { safeQuery as query } from '../../db/pool.js';

/**
 * Facility Resolution Service
 * 
 * Resolves extracted facility names to canonical facilities in the database.
 * Uses a hierarchy of matching strategies:
 * 1. Exact ID match
 * 2. Exact code match
 * 3. Exact name match (case-insensitive)
 * 4. Normalized name match (abbreviations, whitespace, punctuation, Indian variations)
 * 5. Fuzzy/semantic matching with contextual evidence
 * 6. Ambiguous/review
 */

export interface FacilityResolutionInput {
    /** Extracted facility name from document */
    extractedName: string;
    /** Organization ID for context */
    organizationId?: string;
    /** Geography (country) for context */
    geography?: string;
    /** Optional facility code if present in document */
    facilityCode?: string;
    /** Optional organization business unit */
    businessUnitId?: string;
    /** Optional supplier name for context */
    supplier?: string;
    /** Optional document type for facility type alignment */
    documentType?: string;
    /** Optional historical confirmed mappings for this organization */
    historicalMappings?: Array<{ extractedName: string; facilityId: string; confidence: number }>;
}

export interface ResolvedFacility {
    facilityId: string;
    organizationId: string;
    facilityTypeId: string | null;
    name: string;
    code: string | null;
    country: string;
    address: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    coordinates: { lat: number; lng: number } | null;
    commissioningDate: string | null;
    decommissioningDate: string | null;
    capacity: number | null;
    operatingHours: number | null;
    includesScope1: boolean;
    includesScope2: boolean;
    includesScope3: boolean;
    ownershipType: string | null;
    controlType: string | null;
    equitySharePct: number | null;
    isActive: boolean;
    resolutionMethod: 'EXACT_ID' | 'EXACT_CODE' | 'EXACT_NAME' | 'NORMALIZED_NAME' | 'FUZZY_MATCH' | 'CONTEXTUAL_EVIDENCE';
    confidence: number;
    evidence: string;
    candidateSet: Array<{
        facilityId: string;
        name: string;
        code: string | null;
        country: string;
        matchType: string;
        similarity: number;
    }>;
    resolutionStatus: 'RESOLVED' | 'AMBIGUOUS' | 'UNRESOLVED' | 'INVALID';
}

export interface FacilityResolutionResult {
    success: boolean;
    facility?: ResolvedFacility;
    error?: string;
    errorCode?: string;
    ambiguityDetails?: {
        candidates: Array<{
            facilityId: string;
            name: string;
            code: string | null;
            similarity: number;
        }>;
    };
}

export class FacilityResolutionError extends Error {
    constructor(
        message: string,
        public readonly code: string,
        public readonly details?: Record<string, any>
    ) {
        super(message);
        this.name = 'FacilityResolutionError';
    }
}

export class FacilityResolutionService {
    /**
     * Resolve a facility from extracted name and context.
     */
    static async resolveFacility(input: FacilityResolutionInput): Promise<FacilityResolutionResult> {
        // 1. Validate request
        const validation = this.validateInput(input);
        if (!validation.valid) {
            return {
                success: false,
                error: validation.errors.join(', '),
                errorCode: 'INVALID_INPUT'
            };
        }

        const { extractedName, organizationId, geography, facilityCode, businessUnitId } = input;

        console.log(`[FacilityResolution] Resolving: "${extractedName}" orgId=${organizationId} geo=${geography}`);

        // 2. Try exact ID match first (if facilityCode looks like UUID)
        if (facilityCode && this.isValidUUID(facilityCode)) {
            return await this.resolveById(facilityCode, organizationId);
        }

        // 3. Try exact code match
        if (facilityCode) {
            const codeResult = await this.resolveByCode(facilityCode, organizationId);
            if (codeResult.success) return codeResult;
        }

        // 4. Try exact name match
        const exactNameResult = await this.resolveByExactName(extractedName, organizationId, geography);
        console.log(`[FacilityResolution] Exact name result: ${exactNameResult.success ? 'FOUND' : 'NOT_FOUND'}`);
        if (exactNameResult.success) return exactNameResult;

        // 5. Try normalized name match
        const normalizedResult = await this.resolveByNormalizedName(extractedName, organizationId, geography);
        console.log(`[FacilityResolution] Normalized name result: ${normalizedResult.success ? 'FOUND' : 'NOT_FOUND'}`);
        if (normalizedResult.success) return normalizedResult;

        // 6. Try fuzzy/semantic match with rich context
        const context = {
            supplier: input.supplier,
            documentType: input.documentType,
            historicalMappings: input.historicalMappings
        };
        const fuzzyResult = await this.resolveByFuzzyMatch(extractedName, organizationId, geography, businessUnitId, context);
        console.log(`[FacilityResolution] Fuzzy match result: ${fuzzyResult.success ? 'FOUND' : 'NOT_FOUND'}`);
        if (fuzzyResult.success) return fuzzyResult;

        // 7. No match found
        return {
            success: false,
            error: `No facility found matching "${extractedName}"`,
            errorCode: 'FACILITY_NOT_FOUND'
        };
    }

    /**
     * Resolve facility by exact UUID
     */
    private static async resolveById(facilityId: string, organizationId?: string): Promise<FacilityResolutionResult> {
        let sql = `
            SELECT f.*, ft.name as facility_type_name
            FROM facilities f
            LEFT JOIN facility_types ft ON f.facility_type_id = ft.type_id
            WHERE f.facility_id = $1
        `;
        const params = [facilityId];

        if (organizationId) {
            sql += ` AND f.org_id = $2`;
            params.push(organizationId);
        }

        const { rows } = await query(sql, params);

        if (rows.length === 0) {
            return {
                success: false,
                error: `Facility with ID ${facilityId} not found`,
                errorCode: 'FACILITY_NOT_FOUND'
            };
        }

        return {
            success: true,
            facility: this.buildResolvedFacility(rows[0], 'EXACT_ID', 1.0, `Exact ID match: ${facilityId}`)
        };
    }

    /**
     * Resolve facility by exact code match
     */
    private static async resolveByCode(facilityCode: string, organizationId?: string): Promise<FacilityResolutionResult> {
        let sql = `
            SELECT f.*, ft.name as facility_type_name
            FROM facilities f
            LEFT JOIN facility_types ft ON f.facility_type_id = ft.type_id
            WHERE f.code = $1
        `;
        const params = [facilityCode];

        if (organizationId) {
            sql += ` AND f.org_id = $2`;
            params.push(organizationId);
        }

        const { rows } = await query(sql, params);

        if (rows.length === 0) {
            return {
                success: false,
                error: `Facility with code ${facilityCode} not found`,
                errorCode: 'FACILITY_CODE_NOT_FOUND'
            };
        }

        if (rows.length > 1) {
            return {
                success: false,
                error: `Multiple facilities found with code ${facilityCode}`,
                errorCode: 'AMBIGUOUS_FACILITY_CODE',
                ambiguityDetails: {
                    candidates: rows.map(r => ({
                        facilityId: r.facility_id,
                        name: r.name,
                        code: r.code,
                        similarity: 1.0
                    }))
                }
            };
        }

        return {
            success: true,
            facility: this.buildResolvedFacility(rows[0], 'EXACT_CODE', 1.0, `Exact code match: ${facilityCode}`)
        };
    }

    /**
     * Resolve facility by exact name match (case-insensitive)
     */
    private static mapGeography(geography: string): string {
        const map: Record<string, string> = {
            'IN': 'INDIA',
            'US': 'UNITED STATES',
            'CN': 'CHINA',
            'EU': 'EUROPEAN UNION',
            'GB': 'UNITED KINGDOM',
            'JP': 'JAPAN',
            'AU': 'AUSTRALIA',
            'BR': 'BRAZIL',
            'CA': 'CANADA',
        };
        return map[geography.toUpperCase()] || geography.toUpperCase();
    }

    private static async resolveByExactName(extractedName: string, organizationId?: string, geography?: string): Promise<FacilityResolutionResult> {
        let sql = `
            SELECT f.*, ft.name as facility_type_name
            FROM facilities f
            LEFT JOIN facility_types ft ON f.facility_type_id = ft.type_id
            WHERE LOWER(f.name) = LOWER($1)
        `;
        const params = [extractedName.trim()];

        if (organizationId) {
            sql += ` AND f.org_id = $2`;
            params.push(organizationId);
        }

        if (geography) {
            sql += ` AND f.country = $${params.length + 1}`;
            params.push(this.mapGeography(geography));
        }

        console.log(`[FacilityResolution] Exact name query: ${sql}`);
        console.log(`[FacilityResolution] Exact name params: ${JSON.stringify(params)}`);

        const { rows } = await query(sql, params);
        console.log(`[FacilityResolution] Exact name rows: ${rows.length}`);

        if (rows.length === 0) {
            return { success: false, error: 'No exact name match', errorCode: 'NO_EXACT_NAME_MATCH' };
        }

        if (rows.length > 1) {
            return {
                success: false,
                error: `Multiple facilities with name "${extractedName}"`,
                errorCode: 'AMBIGUOUS_FACILITY_NAME',
                ambiguityDetails: {
                    candidates: rows.map(r => ({
                        facilityId: r.facility_id,
                        name: r.name,
                        code: r.code,
                        similarity: 1.0
                    }))
                }
            };
        }

        return {
            success: true,
            facility: this.buildResolvedFacility(rows[0], 'EXACT_NAME', 0.95, `Exact name match: ${extractedName}`)
        };
    }

    /**
     * Resolve facility by normalized name match
     * Handles abbreviations, whitespace, punctuation differences, Indian variations
     */
    private static async resolveByNormalizedName(extractedName: string, organizationId?: string, geography?: string): Promise<FacilityResolutionResult> {
        const normalizedInput = this.normalizeFacilityName(extractedName).compact;
        
        let sql = `
            SELECT f.*, ft.name as facility_type_name
            FROM facilities f
            LEFT JOIN facility_types ft ON f.facility_type_id = ft.type_id
        `;
        const params = [];

        if (organizationId) {
            sql += ` WHERE f.org_id = $1`;
            params.push(organizationId);
        }

        if (geography) {
            sql += params.length > 0 ? ` AND` : ` WHERE`;
            sql += ` f.country = $${params.length + 1}`;
            params.push(this.mapGeography(geography));
        }

        console.log(`[FacilityResolution] Normalized query: ${sql}`);
        console.log(`[FacilityResolution] Normalized params: ${JSON.stringify(params)}`);
        console.log(`[FacilityResolution] Normalized input (compact): ${normalizedInput}`);

        const { rows } = await query(sql, params);
        console.log(`[FacilityResolution] Normalized rows: ${rows.length}`);

        // Find best match by normalized name
        let bestMatch = null;
        let bestSimilarity = 0;

        for (const row of rows) {
            const normalizedDbName = this.normalizeFacilityName(row.name).compact;
            const similarity = this.calculateSimilarity(normalizedInput, normalizedDbName);
            console.log(`[FacilityResolution] DB name: ${row.name} -> normalized: ${normalizedDbName} similarity: ${similarity}`);
            
            if (similarity > bestSimilarity && similarity >= 0.7) {
                bestSimilarity = similarity;
                bestMatch = row;
            }
        }

        if (!bestMatch) {
            return { success: false, error: 'No normalized name match', errorCode: 'NO_NORMALIZED_MATCH' };
        }

        return {
            success: true,
            facility: this.buildResolvedFacility(bestMatch, 'NORMALIZED_NAME', bestSimilarity, 
                `Normalized name match: ${extractedName} ~ ${bestMatch.name}`)
        };
    }

    /**
     * Resolve facility using fuzzy/semantic matching with rich context
     * Candidate generation uses: name, code, aliases, city, state, organization, business unit, supplier, document context, historical confirmed mappings
     */
    private static async resolveByFuzzyMatch(
        extractedName: string, 
        organizationId?: string, 
        geography?: string,
        businessUnitId?: string,
        context?: {
            supplier?: string;
            documentType?: string;
            historicalMappings?: Array<{ extractedName: string; facilityId: string; confidence: number }>;
        }
    ): Promise<FacilityResolutionResult> {
        let sql = `
            SELECT f.*, ft.name as facility_type_name,
                   o.name as org_name, bu.name as bu_name
            FROM facilities f
            LEFT JOIN facility_types ft ON f.facility_type_id = ft.type_id
            LEFT JOIN organizations o ON f.org_id = o.org_id
            LEFT JOIN business_units bu ON f.bu_id = bu.bu_id
            WHERE f.is_active = TRUE
        `;
        const params = [];

        if (organizationId) {
            sql += ` AND f.org_id = $${params.length + 1}`;
            params.push(organizationId);
        }

        if (geography) {
            sql += ` AND f.country = $${params.length + 1}`;
            params.push(this.mapGeography(geography));
        }

        if (businessUnitId) {
            sql += ` AND f.bu_id = $${params.length + 1}`;
            params.push(businessUnitId);
        }

        const { rows } = await query(sql, params);
        console.log(`[FacilityResolution] Fuzzy candidates: ${rows.length}`);

        if (rows.length === 0) {
            return { success: false, error: 'No facilities found in context', errorCode: 'NO_CONTEXTUAL_MATCH' };
        }

        // Score candidates by multiple factors
        const scoredCandidates = rows.map(row => {
            const nameSimilarity = this.calculateSimilarity(
                this.normalizeFacilityName(extractedName).compact,
                this.normalizeFacilityName(row.name).compact
            );
            console.log(`[FacilityResolution] Candidate: ${row.name} (${row.facility_id}) nameSim=${nameSimilarity.toFixed(2)}`);
            
            // Boost score for exact word matches
            const wordBoost = this.calculateWordOverlap(extractedName, row.name);
            
            // Boost for same organization (strongest contextual signal)
            const orgBoost = organizationId && row.org_id === organizationId ? 0.25 : 0;
            
            // Boost for same geography
            const geoBoost = geography && row.country === geography.toUpperCase() ? 0.15 : 0;
            
            // Boost for business unit
            const buBoost = businessUnitId && row.bu_id === businessUnitId ? 0.15 : 0;
            
            // Boost for city match (if available in context)
            let cityBoost = 0;
            if (context?.supplier && row.city) {
                // Supplier often operates in same city as facility
                // This would need supplier location data - placeholder for now
            }
            
            // Boost for historical confirmed mappings
            let historyBoost = 0;
            if (context?.historicalMappings) {
                const histMatch = context.historicalMappings.find(
                    m => m.facilityId === row.facility_id && m.confidence >= 0.8
                );
                if (histMatch) historyBoost = 0.2;
            }
            
            // Boost for document type + facility type alignment
            let typeBoost = 0;
            if (context?.documentType && row.facility_type_id) {
        const scoredCandidates = rows.map(row => {
            const nameSimilarity = this.calculateSimilarity(
                this.normalizeFacilityName(extractedName).compact,
                this.normalizeFacilityName(row.name).compact
            );
            
            // Boost score for exact word matches
            const wordBoost = this.calculateWordOverlap(extractedName, row.name);
            
            // Boost for same organization (strongest contextual signal)
            const orgBoost = organizationId && row.org_id === organizationId ? 0.25 : 0;
            
            // Boost for same geography
            const geoBoost = geography && row.country === geography.toUpperCase() ? 0.15 : 0;
            
            // Boost for business unit
            const buBoost = businessUnitId && row.bu_id === businessUnitId ? 0.15 : 0;
            
            // Boost for city match (if available in context)
            let cityBoost = 0;
            if (context?.supplier && row.city) {
                // Supplier often operates in same city as facility
                // This would need supplier location data - placeholder for now
            }
            
            // Boost for historical confirmed mappings
            let historyBoost = 0;
            if (context?.historicalMappings) {
                const histMatch = context.historicalMappings.find(
                    m => m.facilityId === row.facility_id && m.confidence >= 0.8
                );
                if (histMatch) historyBoost = 0.2;
            }
            
            // Boost for document type + facility type alignment
            let typeBoost = 0;
            if (context?.documentType && row.facility_type_id) {
                const typeAlignment: Record<string, string[]> = {
                    'ELECTRICITY_BILL': ['MANUFACTURING', 'OFFICE', 'WAREHOUSE'],
                    'FUEL_INVOICE': ['MANUFACTURING', 'DEPOT', 'WAREHOUSE'],
                    'FREIGHT_INVOICE': ['WAREHOUSE', 'DEPOT', 'LOGISTICS_CENTER'],
                    'TRAVEL_DOCUMENT': ['OFFICE', 'BRANCH'],
                    'WASTE_MANIFEST': ['MANUFACTURING', 'TREATMENT_PLANT'],
                };
                if (typeAlignment[context.documentType]?.includes(row.facility_type_id)) {
                    typeBoost = 0.1;
                }
            }
            
            const totalScore = nameSimilarity * 0.45 + wordBoost * 0.15 + orgBoost + geoBoost + buBoost + historyBoost + typeBoost;

            return {
                facility: row,
                similarity: totalScore,
                nameSimilarity,
                wordBoost,
                orgBoost,
                geoBoost,
                buBoost,
                historyBoost,
                typeBoost
            };
        });

        // Sort by score descending
        scoredCandidates.sort((a, b) => b.similarity - a.similarity);

        const best = scoredCandidates[0];
        
        // Check for ambiguity - if top 2 candidates are very close, route to REVIEW
        if (scoredCandidates.length > 1 && scoredCandidates[1].similarity >= best.similarity - 0.08) {
            return {
                success: false,
                error: 'Ambiguous facility match - multiple similar candidates',
                errorCode: 'AMBIGUOUS_FACILITY_MATCH',
                ambiguityDetails: {
                    candidates: scoredCandidates.slice(0, 5).map(c => ({
                        facilityId: c.facility.facility_id,
                        name: c.facility.name,
                        code: c.facility.code,
                        similarity: Math.round(c.similarity * 100) / 100
                    }))
                }
            };
        }

        if (best.similarity < 0.55) {
            return { success: false, error: 'Low confidence match', errorCode: 'LOW_CONFIDENCE_MATCH' };
        }

        return {
            success: true,
            facility: this.buildResolvedFacility(best.facility, 'CONTEXTUAL_EVIDENCE', best.similarity,
                `Contextual match: ${extractedName} ~ ${best.facility.name} (orgBoost: ${best.orgBoost}, geoBoost: ${best.geoBoost}, historyBoost: ${best.historyBoost}, typeBoost: ${best.typeBoost})`)
        };
    }

    /**
     * Normalize facility name for comparison
     * Handles Indian English variations, abbreviations, and common patterns
     */
    private static normalizeFacilityName(name: string): string {
        let normalized = name
            .toLowerCase()
            .trim();
        
        // Expand common Indian abbreviations before removing punctuation
        const abbreviations: Record<string, string> = {
            'mfg': 'manufacturing',
            'mfr': 'manufacturing',
            'plant': 'plant',
            'unit': 'unit',
            'works': 'works',
            'factory': 'factory',
            'fac': 'facility',
            'bldg': 'building',
            'bld': 'building',
            'pl': 'plant',
            'pvt': 'private',
            'ltd': 'limited',
            'corp': 'corporation',
            'ind': 'industries',
            'engg': 'engineering',
            'chem': 'chemical',
            'pharma': 'pharmaceutical',
            'text': 'textile',
            'auto': 'automotive',
            'elec': 'electrical',
            'mech': 'mechanical',
            'prod': 'production',
            'proc': 'process',
            'dev': 'development',
            'r&d': 'research and development',
            'rnd': 'research and development',
            'qc': 'quality control',
            'qa': 'quality assurance',
            'hr': 'human resources',
            'it': 'information technology',
            'admin': 'administration',
            'accts': 'accounts',
            'fin': 'finance',
            'mktg': 'marketing',
            'sales': 'sales',
            'dist': 'distribution',
            'wh': 'warehouse',
            'whs': 'warehouse',
            'godown': 'warehouse',
            'depot': 'depot',
            'hub': 'hub',
            'dc': 'distribution center',
            'fc': 'fulfillment center',
            'sez': 'special economic zone',
            'epz': 'export processing zone',
        };
        
        // Replace abbreviations (word boundaries)
        for (const [abbr, full] of Object.entries(abbreviations)) {
            const regex = new RegExp(`\\b${abbr}\\b`, 'gi');
            normalized = normalized.replace(regex, full);
        }
        
        // Remove punctuation and normalize whitespace
        normalized = normalized
            .replace(/[.,]/g, '')
            .replace(/[()]/g, '')
            .replace(/[&]/g, 'and')
            .replace(/[-]/g, ' ')
            .replace(/['']/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        
        // Also create a compact version without spaces for comparison
        const compact = normalized.replace(/\s+/g, '');
        
        return { normalized, compact };
    }

    /**
     * Calculate similarity between two strings (Jaro-Winkler approximation)
     */
    private static calculateSimilarity(s1: string, s2: string): number {
        if (s1 === s2) return 1.0;
        if (!s1 || !s2) return 0;

        const longer = s1.length > s2.length ? s1 : s2;
        const shorter = s1.length > s2.length ? s2 : s1;
        
        if (longer.length === 0) return 1.0;
        
        // Simple Levenshtein-based similarity
        const editDistance = this.levenshteinDistance(longer, shorter);
        return 1 - editDistance / longer.length;
    }

    /**
     * Levenshtein distance
     */
    private static levenshteinDistance(s1: string, s2: string): number {
        const costs = [];
        for (let i = 0; i <= s1.length; i++) {
            costs[i] = i;
        }
        
        for (let j = 1; j <= s2.length; j++) {
            let prev = costs[0];
            costs[0] = j;
            
            for (let i = 1; i <= s1.length; i++) {
                const cur = costs[i];
                if (s1[i - 1] === s2[j - 1]) {
                    costs[i] = prev;
                } else {
                    costs[i] = Math.min(costs[i - 1], costs[i], prev) + 1;
                }
                prev = cur;
            }
        }
        
        return costs[s1.length];
    }

    /**
     * Calculate word overlap boost
     */
    private static calculateWordOverlap(s1: string, s2: string): number {
        const words1 = s1.toLowerCase().split(/\s+/).filter(w => w.length > 2);
        const words2 = s2.toLowerCase().split(/\s+/).filter(w => w.length > 2);
        
        if (words1.length === 0 || words2.length === 0) return 0;
        
        let overlap = 0;
        for (const w1 of words1) {
            if (words2.includes(w1)) overlap++;
        }
        
        return overlap / Math.max(words1.length, words2.length);
    }

    /**
     * Build resolved facility object
     */
    private static buildResolvedFacility(row: any, method: ResolvedFacility['resolutionMethod'], confidence: number, evidence: string): ResolvedFacility {
        return {
            facilityId: row.facility_id,
            organizationId: row.org_id,
            facilityTypeId: row.facility_type_id,
            name: row.name,
            code: row.code,
            country: row.country,
            address: row.address,
            city: row.city,
            state: row.state,
            postalCode: row.postal_code,
            coordinates: row.coordinates,
            commissioningDate: row.commissioning_date,
            decommissioningDate: row.decommissioning_date,
            capacity: row.capacity ? Number(row.capacity) : null,
            operatingHours: row.operating_hours ? Number(row.operating_hours) : null,
            includesScope1: row.includes_scope_1,
            includesScope2: row.includes_scope_2,
            includesScope3: row.includes_scope_3,
            ownershipType: row.ownership_type,
            controlType: row.control_type,
            equitySharePct: row.equity_share_pct ? Number(row.equity_share_pct) : null,
            isActive: row.is_active,
            resolutionMethod: method,
            confidence: Math.round(confidence * 100) / 100,
            evidence: evidence,
            candidateSet: [], // Would be populated in full implementation
            resolutionStatus: 'RESOLVED'
        };
    }

    private static validateInput(input: FacilityResolutionInput): { valid: boolean; errors: string[] } {
        const errors: string[] = [];

        if (!input.extractedName || !input.extractedName.trim()) {
            errors.push('extractedName is required');
        }

        return { valid: errors.length === 0, errors };
    }

    private static isValidUUID(str: string): boolean {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        return uuidRegex.test(str);
    }
}

export default FacilityResolutionService;