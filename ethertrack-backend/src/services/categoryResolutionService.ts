/**
 * Category Resolution Service
 * 
 * Maps extracted activity descriptions to canonical GHG Protocol categories
 * Uses a hierarchy: Rules → ML → LLM → Human Review
 */

import { safeQuery as query } from '../../db/pool.js';

export interface CategoryResolutionInput {
    activityDescription: string;
    unit?: string;
    supplier?: string;
    geography?: string;
    scope?: 1 | 2 | 3;
    facilityName?: string;
}

export interface CategoryResolutionResult {
    success: boolean;
    categoryCode?: string;
    categoryName?: string;
    ghgScope?: 1 | 2 | 3;
    ghgCategory?: string;
    confidence: number;
    resolutionMethod: 'EXACT_RULE' | 'ML_MODEL' | 'LLM_INFERENCE' | 'HUMAN_REVIEW';
    alternatives?: Array<{
        categoryCode: string;
        categoryName: string;
        confidence: number;
    }>;
    evidence?: string;
    error?: string;
    errorCode?: string;
}

export interface CategoryMapping {
    categoryCode: string;
    categoryName: string;
    ghgScope: 1 | 2 | 3;
    ghgCategory: string;
    aliases: string[];
    keywords: string[];
    unitPatterns: string[];
    supplierPatterns: string[];
    facilityPatterns: string[];
}

export class CategoryResolutionService {
    private static mappings: CategoryMapping[] = [];
    private static initialized = false;

    /**
     * Initialize with canonical GHG Protocol category mappings
     */
    static async initialize(): Promise<void> {
        if (this.initialized) return;
        
        // Load from database first
        await this.loadFromDatabase();
        
        // Merge built-in mappings, preferring built-in for known categories
        this.mergeBuiltInMappings();
        
        this.initialized = true;
        console.log(`[CategoryResolutionService] Initialized with ${this.mappings.length} category mappings`);
    }

    /**
     * Load category mappings from database
     */
    private static async loadFromDatabase(): Promise<void> {
        try {
            const { rows } = await query(`
                SELECT 
                    ac.category_code as "categoryCode",
                    ac.name as "categoryName",
                    ac.ghg_scope as "ghgScope",
                    ac.description,
                    ac.required_fields as "requiredFields",
                    ac.unit_options as "unitOptions",
                    ef.factor_code as "suggestedFactorCode",
                    ef.category as "suggestedCategory",
                    ef.sub_category as "suggestedSubCategory"
                FROM activity_categories ac
                LEFT JOIN emission_factors ef ON ac.suggested_factor_id = ef.factor_id
                WHERE ac.is_active = TRUE
            `);

            for (const row of rows) {
                this.mappings.push({
                    categoryCode: row.categoryCode,
                    categoryName: row.categoryName,
                    ghgScope: row.ghgScope,
                    ghgCategory: row.description || row.categoryName,
                    aliases: this.generateAliases(row.categoryCode, row.categoryName),
                    keywords: this.generateKeywords(row.categoryCode, row.categoryName, row.description),
                    unitPatterns: this.parseUnitOptions(row.unitOptions),
                    supplierPatterns: [],
                    facilityPatterns: []
                });
            }
            console.log(`[CategoryResolutionService] Loaded ${rows.length} mappings from database`);
        } catch (error) {
            console.warn('[CategoryResolutionService] Could not load from database:', error);
        }
    }

    /**
     * Generate aliases for a category
     */
    private static generateAliases(categoryCode: string, categoryName: string): string[] {
        const aliases = [categoryCode, categoryName];
        
        // Common variations
        const variations: Record<string, string[]> = {
            'GRID_ELECTRICITY': ['electricity', 'power', 'grid power', 'purchased electricity'],
            'DIESEL_COMBUSTION': ['diesel', 'HSD', 'high speed diesel', 'diesel fuel'],
            'PETROL_COMBUSTION': ['petrol', 'gasoline', 'motor spirit'],
            'LPG_COMBUSTION': ['LPG', 'liquefied petroleum gas', 'propane'],
            'NATURAL_GAS_COMBUSTION': ['natural gas', 'PNG', 'CNG', 'piped natural gas'],
            'COAL_COMBUSTION': ['coal', 'steam coal', 'thermal coal'],
            'BUSINESS_TRAVEL': ['business travel', 'corporate travel', 'employee travel'],
            'UPSTREAM_TRANSPORT': ['freight', 'transport', 'logistics', 'shipping'],
            'WASTE_LANDFILL': ['landfill', 'waste disposal'],
            'WASTE_RECYCLING': ['recycling', 'waste recycling'],
        };
        
        if (variations[categoryCode]) {
            aliases.push(...variations[categoryCode]);
        }
        
        return aliases;
    }

    /**
     * Generate keywords for a category
     */
    private static generateKeywords(categoryCode: string, categoryName: string, description?: string): string[] {
        const keywords = [categoryCode.toLowerCase(), categoryName.toLowerCase()];
        
        if (description) {
            const words = description.toLowerCase()
                .replace(/[.,;:()]/g, ' ')
                .split(/\s+/)
                .filter(w => w.length > 3);
            keywords.push(...words);
        }
        
        return [...new Set(keywords)];
    }

    /**
     * Parse unit options from JSONB
     */
    private static parseUnitOptions(unitOptions: any): string[] {
        if (!unitOptions) return [];
        if (Array.isArray(unitOptions)) return unitOptions.map(u => u.toLowerCase());
        if (typeof unitOptions === 'object') return Object.values(unitOptions).flat().map(u => String(u).toLowerCase());
        return [];
    }

/**
     * Merge built-in mappings with database mappings
     * Prefers built-in mappings for known categories (they have better aliases/keywords)
     */
    private static mergeBuiltInMappings(): void {
        const builtInMappings: CategoryMapping[] = [
            // Scope 1 - Direct Emissions
            {
                categoryCode: 'STATIONARY_COMBUSTION_DIESEL',
                categoryName: 'Stationary Combustion - Diesel',
                ghgScope: 1,
                ghgCategory: 'Stationary Combustion',
                aliases: ['diesel', 'HSD', 'high speed diesel', 'diesel fuel', 'generator diesel', 'diesel oil'],
                keywords: ['diesel', 'generator', 'dg set', 'backup power', 'hsd', 'high speed diesel', 'diesel oil', 'fuel oil'],
                unitPatterns: ['l', 'litre', 'litres', 'kl', 'kilolitre', 'ml', 'liter', 'liters'],
                supplierPatterns: ['iocl', 'bpcl', 'hpcl', 'shell', 'reliance', 'essar', 'nayara'],
                facilityPatterns: ['dg', 'generator', 'genset', 'dg set', 'power plant', 'dg room'],
            },
            {
                categoryCode: 'STATIONARY_COMBUSTION_PETROL',
                categoryName: 'Stationary Combustion - Petrol',
                ghgScope: 1,
                ghgCategory: 'Stationary Combustion',
                aliases: ['petrol', 'gasoline', 'motor spirit', 'MS'],
                keywords: ['petrol', 'gasoline', 'motor spirit', 'generator', 'ms'],
                unitPatterns: ['l', 'litre', 'litres', 'kl', 'liter', 'liters'],
                supplierPatterns: ['iocl', 'bpcl', 'hpcl', 'shell', 'essar'],
                facilityPatterns: ['generator', 'vehicle', 'pump', 'genset'],
            },
            {
                categoryCode: 'STATIONARY_COMBUSTION_NATURAL_GAS',
                categoryName: 'Stationary Combustion - Natural Gas',
                ghgScope: 1,
                ghgCategory: 'Stationary Combustion',
                aliases: ['natural gas', 'PNG', 'CNG', 'piped natural gas', 'NG'],
                keywords: ['natural gas', 'png', 'cng', 'piped gas', 'gail', 'mgl', 'igl', 'cggl', 'tngl', 'city gas'],
                unitPatterns: ['scm', 'nm3', 'm3', 'kg', 'scm', 'sm3'],
                supplierPatterns: ['gail', 'mgl', 'igl', 'cggl', 'tngl', 'ggpl', 'iggl'],
                facilityPatterns: ['boiler', 'heater', 'furnace', 'oven', 'cogen', 'chp'],
            },
            {
                categoryCode: 'STATIONARY_COMBUSTION_LPG',
                categoryName: 'Stationary Combustion - LPG',
                ghgScope: 1,
                ghgCategory: 'Stationary Combustion',
                aliases: ['LPG', 'liquefied petroleum gas', 'propane', 'butane'],
                keywords: ['lpg', 'propane', 'butane', 'cylinder', 'bottled gas', 'lpg cylinder'],
                unitPatterns: ['kg', 'tonne', 'cylinder', 'bottle', 'mt'],
                supplierPatterns: ['iocl', 'bpcl', 'hpcl', 'bharat gas', 'super gas', 'total gas'],
                facilityPatterns: ['canteen', 'kitchen', 'forklift', 'heating', 'pantry', 'cafeteria'],
            },
            {
                categoryCode: 'STATIONARY_COMBUSTION_COAL',
                categoryName: 'Stationary Combustion - Coal',
                ghgScope: 1,
                ghgCategory: 'Stationary Combustion',
                aliases: ['coal', 'steam coal', 'thermal coal', 'coking coal'],
                keywords: ['coal', 'steam coal', 'thermal coal', 'coking coal', 'grade', 'gcv', 'ncv', 'ash', 'moisture'],
                unitPatterns: ['tonne', 'mt', 'kg', 'ton', 'metric ton'],
                supplierPatterns: ['cil', 'sccl', 'mcl', 'ecl', 'bccl', 'necl', 'secl', 'wccl', 'mahanadi coalfields'],
                facilityPatterns: ['boiler', 'power plant', 'cement', 'steel', 'sponge iron', 'thermal power'],
            },
            {
                categoryCode: 'STATIONARY_COMBUSTION_FURNACE_OIL',
                categoryName: 'Stationary Combustion - Furnace Oil',
                ghgScope: 1,
                ghgCategory: 'Stationary Combustion',
                aliases: ['furnace oil', 'FO', 'LSHS', 'low sulphur heavy stock', 'HFO', 'heavy fuel oil'],
                keywords: ['furnace oil', 'fuel oil', 'heavy fuel oil', 'lshs', 'hfo', 'boiler fuel'],
                unitPatterns: ['l', 'litre', 'litres', 'kl', 'mt', 'tonne', 'kg'],
                supplierPatterns: ['iocl', 'bpcl', 'hpcl', 'shell', 'reliance'],
                facilityPatterns: ['boiler', 'furnace', 'heater', 'power plant'],
            },
            {
                categoryCode: 'STATIONARY_COMBUSTION_BIOMASS',
                categoryName: 'Stationary Combustion - Biomass',
                ghgScope: 1,
                ghgCategory: 'Stationary Combustion',
                aliases: ['biomass', 'briquette', 'pellet', 'agricultural waste', 'rice husk', 'bagasse'],
                keywords: ['biomass', 'briquette', 'pellet', 'rice husk', 'bagasse', 'agri waste', 'groundnut shell'],
                unitPatterns: ['tonne', 'mt', 'kg', 'ton'],
                supplierPatterns: ['biomass supplier', 'agri waste'],
                facilityPatterns: ['boiler', 'biomass boiler', 'cogen'],
            },
            {
                categoryCode: 'STEAM_PURCHASED',
                categoryName: 'Purchased Steam',
                ghgScope: 2,
                ghgCategory: 'Purchased Heat/Steam',
                aliases: ['steam', 'purchased steam', 'process steam', 'saturated steam', 'superheated steam'],
                keywords: ['steam', 'process steam', 'saturated steam', 'superheated steam', 'steam supply'],
                unitPatterns: ['tonne', 't', 'mt', 'kg', 'mwh', 'gj', 'mwh'],
                supplierPatterns: ['steam supply', 'utility', 'cogen', 'district heating'],
                facilityPatterns: ['process', 'heating', 'sterilization', 'autoclave'],
            },
            
            // Scope 2 - Indirect Energy
            {
                categoryCode: 'PURCHASED_ELECTRICITY',
                categoryName: 'Purchased Electricity',
                ghgScope: 2,
                ghgCategory: 'Purchased Electricity',
                aliases: ['electricity', 'power', 'grid power', 'purchased electricity', 'electricity bill', 'electric bill', 'power bill', 'utility bill', 'energy bill'],
                keywords: ['electricity', 'power', 'consumption', 'units', 'kwh', 'kwh', 'discom', 'utility', 'bill', 'meter', 'reading', 'tariff', 'rate', 'demand', 'contract demand', 'kva', 'kw', 'pf', 'power factor'],
                unitPatterns: ['kwh', 'mwh', 'gwh', 'units', 'kva', 'kw', 'kvarh'],
                supplierPatterns: ['discom', 'tneb', 'tangedco', 'msedcl', 'bescom', 'kseb', 'dgvcl', 'mgvcl', 'pgvcl', 'uppcl', 'hpseb', 'apdiscom', 'tsdiscom', 'cesc', 'tpdcl', 'bypl', 'ndpl', 'torrent power', 'adani electricity', 'bpl', 'kec', 'mesco', 'jvvnl', 'avvnl', 'jdvvnl', 'pspcl', 'hpsebl', 'jklpcl', 'upcl', 'wbseedcl', 'tsspdcl', 'tsnpdcl'],
                facilityPatterns: ['plant', 'factory', 'office', 'building', 'campus', 'facility', 'unit'],
            },
            {
                categoryCode: 'GRID_ELECTRICITY_PAT',
                categoryName: 'Grid Electricity PAT',
                ghgScope: 2,
                ghgCategory: 'Purchased Electricity',
                aliases: ['pat electricity', 'perform achieve trade', 'pat'],
                keywords: ['pat', 'perform achieve trade', 'energy intensive', 'designated consumer', 'sec', 'specific energy consumption'],
                unitPatterns: ['kwh', 'mwh', 'kva', 'toe'],
                supplierPatterns: [],
                facilityPatterns: [],
            },
            {
                categoryCode: 'HEAT_PURCHASED',
                categoryName: 'Purchased Heat',
                ghgScope: 2,
                ghgCategory: 'Purchased Heat/Steam',
                aliases: ['heat', 'purchased heat', 'district heating', 'hot water'],
                keywords: ['heat', 'purchased heat', 'district heating', 'hot water', 'thermal energy'],
                unitPatterns: ['mwh', 'gj', 'kwh', 'mmbtu'],
                supplierPatterns: [],
                facilityPatterns: [],
            },
            
            // Scope 3 - Value Chain
            {
                categoryCode: 'UPSTREAM_TRANSPORT',
                categoryName: 'Upstream Transportation',
                ghgScope: 3,
                ghgCategory: 'Category 4: Upstream Transportation and Distribution',
                aliases: ['freight', 'transport', 'logistics', 'shipping', 'inbound freight', 'outbound freight', 'transportation'],
                keywords: ['freight', 'transport', 'logistics', 'shipment', 'courier', 'lorry receipt', 'lr', 'waybill', 'consignment'],
                unitPatterns: ['tkm', 'tonne-km', 'tonne-kilometer', 'km', 'shipment', 'tonne', 'mt'],
                supplierPatterns: ['tci', 'vrl', 'blue dart', 'dtc', 'ghl', 'mahindra logistics', 'delhivery', 'safexpress', 'xpressbees', 'ekart', 'shadowfax', 'rivigo', 'blackbuck', 'trukker'],
                facilityPatterns: ['warehouse', 'factory', 'plant', 'supplier', 'vendor', 'depot', 'hub'],
            },
            {
                categoryCode: 'DOWNSTREAM_TRANSPORT',
                categoryName: 'Downstream Transportation',
                ghgScope: 3,
                ghgCategory: 'Category 9: Downstream Transportation and Distribution',
                aliases: ['outbound freight', 'downstream transport', 'customer delivery', 'distribution'],
                keywords: ['outbound', 'delivery', 'distribution', 'customer shipment', 'last mile'],
                unitPatterns: ['tkm', 'tonne-km', 'km', 'shipment', 'tonne'],
                supplierPatterns: ['blue dart', 'delhivery', 'xpressbees', 'ekart', 'shadowfax'],
                facilityPatterns: ['warehouse', 'distribution center', 'fulfillment center'],
            },
            {
                categoryCode: 'BUSINESS_TRAVEL_AIR',
                categoryName: 'Business Travel - Air',
                ghgScope: 3,
                ghgCategory: 'Category 6: Business Travel',
                aliases: ['air travel', 'flight', 'air travel', 'domestic flight', 'international flight'],
                keywords: ['flight', 'air travel', 'airline', 'sector', 'airport codes', 'pax', 'passenger', 'boarding pass', 'e-ticket'],
                unitPatterns: ['pkm', 'km', 'mile', 'passenger-km'],
                supplierPatterns: ['air india', 'indigo', 'spicejet', 'vistara', 'akasa', 'go first', 'emirates', 'qatar', 'singapore airlines', 'british airways', 'lufthansa'],
                facilityPatterns: [],
            },
            {
                categoryCode: 'BUSINESS_TRAVEL_RAIL',
                categoryName: 'Business Travel - Rail',
                ghgScope: 3,
                ghgCategory: 'Category 6: Business Travel',
                aliases: ['rail travel', 'train', 'railway', 'irctc'],
                keywords: ['train', 'rail', 'railway', 'irctc', 'ticket', 'pnr', 'coach', 'berth'],
                unitPatterns: ['pkm', 'km', 'passenger-km', 'passenger-kilometer'],
                supplierPatterns: ['irctc', 'indian railways', 'metro', 'rapid metro'],
                facilityPatterns: [],
            },
            {
                categoryCode: 'BUSINESS_TRAVEL_ROAD',
                categoryName: 'Business Travel - Road',
                ghgScope: 3,
                ghgCategory: 'Category 6: Business Travel',
                aliases: ['road travel', 'taxi', 'cab', 'car rental', 'employee car', 'own vehicle'],
                keywords: ['taxi', 'cab', 'uber', 'ola', 'car rental', 'mileage', 'reimbursement', 'own car', 'employee vehicle'],
                unitPatterns: ['km', 'mile', 'pkm', 'litre'],
                supplierPatterns: ['uber', 'ola', 'meru', 'local taxi', 'zoomcar', 'revv', 'myles'],
                facilityPatterns: [],
            },
            {
                categoryCode: 'BUSINESS_TRAVEL_HOTEL',
                categoryName: 'Business Travel - Hotel',
                ghgScope: 3,
                ghgCategory: 'Category 6: Business Travel',
                aliases: ['hotel', 'hotel stay', 'accommodation', 'lodging'],
                keywords: ['hotel', 'stay', 'accommodation', 'lodging', 'room night', 'check-in', 'check-out'],
                unitPatterns: ['night', 'room-night', 'night-stay'],
                supplierPatterns: ['taj', 'oberoi', 'itc', 'marriott', 'hilton', 'hyatt', 'radisson', 'leela', 'ginger', 'treebo', 'oyo'],
                facilityPatterns: [],
            },
            {
                categoryCode: 'EMPLOYEE_COMMUTING',
                categoryName: 'Employee Commuting',
                ghgScope: 3,
                ghgCategory: 'Category 7: Employee Commuting',
                aliases: ['commuting', 'employee commute', 'daily commute', 'office commute'],
                keywords: ['commute', 'commuting', 'daily travel', 'office travel', 'home to office', 'bus', 'metro', 'train', 'carpool', 'bike'],
                unitPatterns: ['pkm', 'km', 'passenger-km', 'day', 'trip'],
                supplierPatterns: ['metro', 'bus', 'railway', 'cab', 'uber', 'ola'],
                facilityPatterns: [],
            },
            {
                categoryCode: 'WASTE_LANDFILL',
                categoryName: 'Waste - Landfill',
                ghgScope: 3,
                ghgCategory: 'Category 5: Waste Generated in Operations',
                aliases: ['landfill', 'waste disposal', 'municipal waste', 'solid waste', 'hazardous waste landfill'],
                keywords: ['landfill', 'waste', 'disposal', 'municipal', 'hazardous waste', 'solid waste', 'tsdf'],
                unitPatterns: ['tonne', 'ton', 'kg', 'm3', 'cubic meter', 'mt'],
                supplierPatterns: ['waste management', 'municipal corporation', 'ramky', 'antony waste', 're sustainability', 'saahas'],
                facilityPatterns: ['landfill site', 'dumping ground', 'tsdf', 'waste facility'],
            },
            {
                categoryCode: 'WASTE_INCINERATION',
                categoryName: 'Waste - Incineration',
                ghgScope: 3,
                ghgCategory: 'Category 5: Waste Generated in Operations',
                aliases: ['incineration', 'waste incineration', 'thermal treatment', 'wte', 'waste to energy'],
                keywords: ['incineration', 'incinerator', 'thermal treatment', 'wte', 'waste to energy', 'mass burn'],
                unitPatterns: ['tonne', 'ton', 'kg', 'm3', 'mt'],
                supplierPatterns: ['waste management', 'municipal corporation'],
                facilityPatterns: ['incinerator', 'wte plant', 'waste to energy plant'],
            },
            {
                categoryCode: 'WASTE_RECYCLING',
                categoryName: 'Waste - Recycling',
                ghgScope: 3,
                ghgCategory: 'Category 5: Waste Generated in Operations',
                aliases: ['recycling', 'waste recycling', 'metal recycling', 'paper recycling', 'plastic recycling'],
                keywords: ['recycling', 'recycled', 'scrap', 'recovery', 'reuse', 'material recovery', 'mrF'],
                unitPatterns: ['tonne', 'ton', 'kg', 'm3', 'mt'],
                supplierPatterns: ['recycling co', 'scrap dealer', 'metal recycler', 'paper mill'],
                facilityPatterns: ['recycling plant', 'scrap yard', 'material recovery facility', 'mrf'],
            },
            {
                categoryCode: 'WASTE_WATER_TREATMENT',
                categoryName: 'Waste Water Treatment',
                ghgScope: 3,
                ghgCategory: 'Category 5: Waste Generated in Operations',
                aliases: ['wastewater', 'sewage', 'effluent treatment', 'etp', 'stp', 'cetp'],
                keywords: ['wastewater', 'sewage', 'effluent', 'etp', 'stp', 'cetp', 'sewage treatment', 'effluent treatment'],
                unitPatterns: ['m3', 'cubic meter', 'kl', 'litre', 'tonne'],
                supplierPatterns: ['water board', 'municipal corporation', 'water supply'],
                facilityPatterns: ['etp', 'stp', 'cetp', 'sewage treatment plant', 'effluent treatment plant'],
            },
            {
                categoryCode: 'REFRIGERANT_R410A',
                categoryName: 'Refrigerant R-410A',
                ghgScope: 1,
                ghgCategory: 'Fugitive Emissions',
                aliases: ['R410A', 'R-410A', 'puron', 'r410a'],
                keywords: ['r410a', 'r-410a', 'refrigerant', 'ac gas', 'hvac', 'top up', 'leak', 'recharge', 'gas charging'],
                unitPatterns: ['kg', 'gm', 'g', 'lb'],
                supplierPatterns: ['hvac', 'refrigeration', 'cooling', 'daikin', 'carrier', 'voltas', 'blue star', 'hitachi', 'lg', 'samsung', 'mitsubishi'],
                facilityPatterns: ['ac', 'hvac', 'chiller', 'cold storage', 'server room', 'data center', 'vrv', 'vrf'],
            },
            {
                categoryCode: 'REFRIGERANT_R22',
                categoryName: 'Refrigerant R-22',
                ghgScope: 1,
                ghgCategory: 'Fugitive Emissions',
                aliases: ['R22', 'R-22', 'freon 22', 'hcfc-22'],
                keywords: ['r22', 'r-22', 'refrigerant', 'ac gas', 'hvac', 'top up', 'leak', 'recharge', 'freon'],
                unitPatterns: ['kg', 'gm', 'g', 'lb'],
                supplierPatterns: ['hvac', 'refrigeration', 'cooling', 'daikin', 'carrier', 'voltas', 'blue star'],
                facilityPatterns: ['ac', 'hvac', 'chiller', 'cold storage', 'old ac'],
            },
            {
                categoryCode: 'REFRIGERANT_R32',
                categoryName: 'Refrigerant R-32',
                ghgScope: 1,
                ghgCategory: 'Fugitive Emissions',
                aliases: ['R32', 'R-32', 'hfc-32', 'difluoromethane'],
                keywords: ['r32', 'r-32', 'refrigerant', 'ac gas', 'hvac', 'top up', 'leak', 'recharge', 'new ac'],
                unitPatterns: ['kg', 'gm', 'g', 'lb'],
                supplierPatterns: ['hvac', 'refrigeration', 'cooling', 'daikin', 'carrier', 'voltas', 'blue star', 'hitachi', 'lg', 'samsung', 'mitsubishi'],
                facilityPatterns: ['ac', 'hvac', 'chiller', 'cold storage', 'server room', 'new ac'],
            },
            {
                categoryCode: 'PURCHASED_GOODS_SERVICES',
                categoryName: 'Purchased Goods and Services',
                ghgScope: 3,
                ghgCategory: 'Category 1: Purchased Goods and Services',
                aliases: ['procurement', 'purchased goods', 'purchased services', 'supplies', 'materials', 'office supplies'],
                keywords: ['procurement', 'purchase', 'supplier', 'vendor', 'materials', 'supplies', 'po', 'purchase order', 'grn', 'goods receipt'],
                unitPatterns: ['kg', 'tonne', 'pcs', 'units', 'set', 'lot', 'm2', 'm3', 'litre'],
                supplierPatterns: [],
                facilityPatterns: ['warehouse', 'store', 'procurement dept', 'purchase dept'],
            },
            {
                categoryCode: 'CAPITAL_GOODS',
                categoryName: 'Capital Goods',
                ghgScope: 3,
                ghgCategory: 'Category 2: Capital Goods',
                aliases: ['capital goods', 'capex', 'fixed assets', 'machinery', 'equipment', 'plant machinery'],
                keywords: ['capital', 'capex', 'machinery', 'equipment', 'plant', 'asset', 'installation', 'commissioning'],
                unitPatterns: ['pcs', 'units', 'set', 'kg', 'tonne'],
                supplierPatterns: [],
                facilityPatterns: ['plant', 'factory', 'project site'],
            },
        ];

        // Merge built-in mappings, replacing database ones for known categories
        // Built-in mappings have better aliases/keywords/patterns
        for (const builtInMapping of builtInMappings) {
            const existingIdx = this.mappings.findIndex(m => m.categoryCode === builtInMapping.categoryCode);
            if (existingIdx >= 0) {
                // Replace with built-in (better aliases/keywords/patterns)
                this.mappings[existingIdx] = builtInMapping;
            } else {
                this.mappings.push(builtInMapping);
            }
        }
    }

    /**
     * Resolve category from extraction input
     */
    static async resolveCategory(input: CategoryResolutionInput): Promise<CategoryResolutionResult> {
        if (!this.initialized) await this.initialize();

        const { activityDescription, unit, supplier, geography, scope, facilityName } = input;

        // Stage 1: Deterministic rule-based matching
        const ruleResult = this.resolveByRules(input);
        if (ruleResult.confidence >= 0.9) {
            return { ...ruleResult, resolutionMethod: 'EXACT_RULE' };
        }

        // Stage 2: ML-based classification (if available)
        // TODO: Integrate ML classifier
        // const mlResult = await this.resolveByML(input);
        // if (mlResult && mlResult.confidence >= 0.8) {
        //     return { ...mlResult, resolutionMethod: 'ML_MODEL' };
        // }

        // Stage 3: LLM-based semantic classification
        // TODO: Integrate LLM classifier
        // const llmResult = await this.resolveByLLM(input);
        // if (llmResult && llmResult.confidence >= 0.75) {
        //     return { ...llmResult, resolutionMethod: 'LLM_INFERENCE' };
        // }

        // Stage 4: Human review for low confidence
        if (ruleResult.confidence < 0.6) {
            return {
                success: true,
                categoryCode: ruleResult.categoryCode,
                categoryName: ruleResult.categoryName,
                ghgScope: ruleResult.ghgScope,
                ghgCategory: ruleResult.ghgCategory,
                confidence: ruleResult.confidence,
                resolutionMethod: 'HUMAN_REVIEW',
                alternatives: ruleResult.alternatives,
                evidence: ruleResult.evidence,
            };
        }

        return { ...ruleResult, resolutionMethod: 'EXACT_RULE' };
    }

    /**
     * Rule-based category resolution
     */
    private static resolveByRules(input: CategoryResolutionInput): {
        categoryCode: string;
        categoryName: string;
        ghgScope: 1 | 2 | 3;
        ghgCategory: string;
        confidence: number;
        alternatives: Array<{ categoryCode: string; categoryName: string; confidence: number }>;
        evidence: string;
    } {
        const { activityDescription, unit, supplier, geography, scope, facilityName } = input;
        const text = `${activityDescription} ${supplier || ''} ${facilityName || ''} ${geography || ''}`.toLowerCase();

        let bestMatch: { mapping: CategoryMapping; score: number } | null = null;
        let bestEvidenceParts: string[] = [];

        for (const mapping of this.mappings) {
            let score = 0;
            const evidenceParts: string[] = [];

            // Check aliases (highest weight)
            for (const alias of mapping.aliases) {
                if (text.includes(alias.toLowerCase())) {
                    score += 10;
                    evidenceParts.push(`alias: "${alias}"`);
                }
            }

            // Check keywords
            for (const keyword of mapping.keywords) {
                if (text.includes(keyword.toLowerCase())) {
                    score += 3;
                    evidenceParts.push(`keyword: "${keyword}"`);
                }
            }

            // Check unit patterns
            if (unit) {
                const unitLower = unit.toLowerCase();
                for (const pattern of mapping.unitPatterns) {
                    if (unitLower.includes(pattern.toLowerCase()) || pattern.includes(unitLower)) {
                        score += 5;
                        evidenceParts.push(`unit: "${unit}" matches "${pattern}"`);
                    }
                }
            }

            // Check supplier patterns
            if (supplier) {
                const supplierLower = supplier.toLowerCase();
                for (const pattern of mapping.supplierPatterns) {
                    if (supplierLower.includes(pattern.toLowerCase())) {
                        score += 4;
                        evidenceParts.push(`supplier: "${pattern}"`);
                        console.log(`[DEBUG resolveByRules] supplier match: "${pattern}" in "${supplierLower}" (+4)`);
                    }
                }
            }

            // Check facility patterns
            if (facilityName) {
                const facilityLower = facilityName.toLowerCase();
                for (const pattern of mapping.facilityPatterns) {
                    if (facilityLower.includes(pattern.toLowerCase())) {
                        score += 3;
                        evidenceParts.push(`facility: "${pattern}"`);
                    }
                }
            }

            // Scope filter
            if (scope && mapping.ghgScope !== scope) {
                score = 0; // Hard filter - scope must match
            }

            if (score > (bestMatch?.score || 0)) {
                bestMatch = { mapping, score };
                bestEvidenceParts = [...evidenceParts];
            }
        }

        if (!bestMatch || bestMatch.score < 10) {
            return {
                categoryCode: 'UNKNOWN',
                categoryName: 'Unknown',
                ghgScope: 1,
                ghgCategory: 'Unknown',
                confidence: 0,
                alternatives: [],
                evidence: 'No matching category found',
            };
        }

        // Find alternatives (second best, etc.)
        const scoredMappings = this.mappings
            .map(m => {
                let score = 0;
                const text = `${activityDescription} ${supplier || ''} ${facilityName || ''} ${geography || ''}`.toLowerCase();
                for (const alias of m.aliases) if (text.includes(alias.toLowerCase())) score += 10;
                for (const keyword of m.keywords) if (text.includes(keyword.toLowerCase())) score += 3;
                if (unit) for (const pattern of m.unitPatterns) if (unit.toLowerCase().includes(pattern.toLowerCase()) || pattern.includes(unit.toLowerCase())) score += 5;
                if (supplier) for (const pattern of m.supplierPatterns) if (supplier.toLowerCase().includes(pattern.toLowerCase())) score += 4;
                if (facilityName) for (const pattern of m.facilityPatterns) if (facilityName.toLowerCase().includes(pattern.toLowerCase())) score += 3;
                if (scope && m.ghgScope !== scope) score = 0;
                return { mapping: m, score };
            })
            .filter(s => s.score > 0)
            .sort((a, b) => b.score - a.score);

        const alternatives = scoredMappings
            .slice(1, 4)
            .map(s => ({
                categoryCode: s.mapping.categoryCode,
                categoryName: s.mapping.categoryName,
                confidence: Math.min(s.score / 100, 1),
            }));

        const confidence = Math.min(bestMatch.score / 35, 1);

        return {
            categoryCode: bestMatch.mapping.categoryCode,
            categoryName: bestMatch.mapping.categoryName,
            ghgScope: bestMatch.mapping.ghgScope,
            ghgCategory: bestMatch.mapping.ghgCategory,
            confidence: Math.max(confidence, 0.5), // Minimum 50% if we have a match
            alternatives,
            evidence: bestMatch ? `Matched: ${bestEvidenceParts.join(', ')} (score: ${bestMatch.score})` : 'No match',
        };
    }

    /**
     * Get all available category mappings
     */
    static getMappings(): CategoryMapping[] {
        return [...this.mappings];
    }

    /**
     * Get mapping by category code
     */
    static getMapping(categoryCode: string): CategoryMapping | undefined {
        return this.mappings.find(m => m.categoryCode === categoryCode);
    }

    /**
     * Add or update a mapping
     */
    static addMapping(mapping: CategoryMapping): void {
        const idx = this.mappings.findIndex(m => m.categoryCode === mapping.categoryCode);
        if (idx >= 0) {
            this.mappings[idx] = mapping;
        } else {
            this.mappings.push(mapping);
        }
    }
}

export default CategoryResolutionService;