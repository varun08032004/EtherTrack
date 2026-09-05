import {
  NaturalLanguageParsingResult,
  AIExtractionContext,
} from './types';

const QUANTITY_PATTERNS = [
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:litres?|liters?|l\b|kl|ml|kilolitres?|kiloliters?|millilitres?)\b/gi,
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:kwh|mwh|gwh|units?)\b/gi,
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:kg|kilograms?|tonnes?|t|mt|metric\s+tons?)\b/gi,
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:km|kilometers?|kilometres?|meters?|metres?|m\b)\b/gi,
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:scm|nm3|m3|cubic\s+meters?)\b/gi,
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:litres?|liters?)\s+(?:of\s+)?(diesel|petrol|gasoline|fuel|lpg|cng|png)\b/gi,
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:kg|tonnes?)\s+(?:of\s+)?(coal|biomass|briquettes?)\b/gi,
];

const ACTIVITY_KEYWORDS: Record<string, { type: string; scope: 1 | 2 | 3; confidence: number }> = {
  // Scope 1
  diesel: { type: 'DIESEL_COMBUSTION', scope: 1, confidence: 0.9 },
  'hsd': { type: 'DIESEL_COMBUSTION', scope: 1, confidence: 0.9 },
  'high speed diesel': { type: 'DIESEL_COMBUSTION', scope: 1, confidence: 0.95 },
  'dg diesel': { type: 'DIESEL_COMBUSTION', scope: 1, confidence: 0.9 },
  'generator diesel': { type: 'DIESEL_COMBUSTION', scope: 1, confidence: 0.9 },
  petrol: { type: 'PETROL_COMBUSTION', scope: 1, confidence: 0.9 },
  gasoline: { type: 'PETROL_COMBUSTION', scope: 1, confidence: 0.9 },
  'motor spirit': { type: 'PETROL_COMBUSTION', scope: 1, confidence: 0.9 },
  'natural gas': { type: 'NATURAL_GAS_COMBUSTION', scope: 1, confidence: 0.9 },
  'piped natural gas': { type: 'NATURAL_GAS_COMBUSTION', scope: 1, confidence: 0.95 },
  png: { type: 'NATURAL_GAS_COMBUSTION', scope: 1, confidence: 0.9 },
  cng: { type: 'CNG_COMBUSTION', scope: 1, confidence: 0.9 },
  'compressed natural gas': { type: 'CNG_COMBUSTION', scope: 1, confidence: 0.95 },
  lpg: { type: 'LPG_COMBUSTION', scope: 1, confidence: 0.9 },
  'liquefied petroleum gas': { type: 'LPG_COMBUSTION', scope: 1, confidence: 0.95 },
  'fuel oil': { type: 'FUEL_OIL_COMBUSTION', scope: 1, confidence: 0.9 },
  'furnace oil': { type: 'FUEL_OIL_COMBUSTION', scope: 1, confidence: 0.9 },
  hfo: { type: 'FUEL_OIL_COMBUSTION', scope: 1, confidence: 0.9 },
  lfo: { type: 'FUEL_OIL_COMBUSTION', scope: 1, confidence: 0.9 },
  coal: { type: 'COAL_COMBUSTION', scope: 1, confidence: 0.9 },
  biomass: { type: 'BIOMASS_COMBUSTION', scope: 1, confidence: 0.9 },
  briquettes: { type: 'BIOMASS_COMBUSTION', scope: 1, confidence: 0.9 },
  bagasse: { type: 'BIOMASS_COMBUSTION', scope: 1, confidence: 0.9 },
  'rice husk': { type: 'BIOMASS_COMBUSTION', scope: 1, confidence: 0.9 },
  'diesel vehicle': { type: 'DIESEL_MOBILE', scope: 1, confidence: 0.9 },
  'diesel transport': { type: 'DIESEL_MOBILE', scope: 1, confidence: 0.9 },
  'fleet diesel': { type: 'DIESEL_MOBILE', scope: 1, confidence: 0.9 },
  'petrol vehicle': { type: 'PETROL_MOBILE', scope: 1, confidence: 0.9 },
  'cng vehicle': { type: 'CNG_MOBILE', scope: 1, confidence: 0.9 },
  'cng bus': { type: 'CNG_MOBILE', scope: 1, confidence: 0.9 },
  atf: { type: 'AVIATION_FUEL', scope: 1, confidence: 0.9 },
  'jet fuel': { type: 'AVIATION_FUEL', scope: 1, confidence: 0.9 },
  'aviation turbine fuel': { type: 'AVIATION_FUEL', scope: 1, confidence: 0.95 },
  'bunker fuel': { type: 'MARINE_FUEL', scope: 1, confidence: 0.9 },
  'marine fuel': { type: 'MARINE_FUEL', scope: 1, confidence: 0.9 },
  vlsfo: { type: 'MARINE_FUEL', scope: 1, confidence: 0.9 },
  lsfo: { type: 'MARINE_FUEL', scope: 1, confidence: 0.9 },
  mgo: { type: 'MARINE_FUEL', scope: 1, confidence: 0.9 },
  r22: { type: 'REFRIGERANT_R22', scope: 1, confidence: 0.9 },
  'r-22': { type: 'REFRIGERANT_R22', scope: 1, confidence: 0.9 },
  'hcfc-22': { type: 'REFRIGERANT_R22', scope: 1, confidence: 0.9 },
  r410a: { type: 'REFRIGERANT_R410A', scope: 1, confidence: 0.9 },
  'r-410a': { type: 'REFRIGERANT_R410A', scope: 1, confidence: 0.9 },
  puron: { type: 'REFRIGERANT_R410A', scope: 1, confidence: 0.9 },
  r32: { type: 'REFRIGERANT_R32', scope: 1, confidence: 0.9 },
  'r-32': { type: 'REFRIGERANT_R32', scope: 1, confidence: 0.9 },
  r134a: { type: 'REFRIGERANT_R134A', scope: 1, confidence: 0.9 },
  'r-134a': { type: 'REFRIGERANT_R134A', scope: 1, confidence: 0.9 },
  sf6: { type: 'SF6_LEAKAGE', scope: 1, confidence: 0.9 },
  'sulfur hexafluoride': { type: 'SF6_LEAKAGE', scope: 1, confidence: 0.95 },
  cement: { type: 'CEMENT_PRODUCTION', scope: 1, confidence: 0.9 },
  clinker: { type: 'CEMENT_PRODUCTION', scope: 1, confidence: 0.9 },
  steel: { type: 'STEEL_PRODUCTION', scope: 1, confidence: 0.9 },
  'crude steel': { type: 'STEEL_PRODUCTION', scope: 1, confidence: 0.95 },

  // Scope 2
  electricity: { type: 'GRID_ELECTRICITY', scope: 2, confidence: 0.95 },
  kwh: { type: 'GRID_ELECTRICITY', scope: 2, confidence: 0.95 },
  power: { type: 'GRID_ELECTRICITY', scope: 2, confidence: 0.85 },
  'grid electricity': { type: 'GRID_ELECTRICITY', scope: 2, confidence: 0.95 },
  'purchased electricity': { type: 'GRID_ELECTRICITY', scope: 2, confidence: 0.95 },
  'eb bill': { type: 'GRID_ELECTRICITY', scope: 2, confidence: 0.9 },
  'electricity bill': { type: 'GRID_ELECTRICITY', scope: 2, confidence: 0.95 },
  'renewable electricity': { type: 'GRID_ELECTRICITY_RENEWABLE', scope: 2, confidence: 0.9 },
  'green power': { type: 'GRID_ELECTRICITY_RENEWABLE', scope: 2, confidence: 0.9 },
  'solar power': { type: 'GRID_ELECTRICITY_RENEWABLE', scope: 2, confidence: 0.9 },
  'wind power': { type: 'GRID_ELECTRICITY_RENEWABLE', scope: 2, confidence: 0.9 },
  'hydro power': { type: 'GRID_ELECTRICITY_RENEWABLE', scope: 2, confidence: 0.9 },
  'green electricity': { type: 'GRID_ELECTRICITY_RENEWABLE', scope: 2, confidence: 0.9 },
  'captive power': { type: 'CAPTIVE_ELECTRICITY', scope: 2, confidence: 0.9 },
  'captive electricity': { type: 'CAPTIVE_ELECTRICITY', scope: 2, confidence: 0.95 },
  'own generation': { type: 'CAPTIVE_ELECTRICITY', scope: 2, confidence: 0.9 },
  steam: { type: 'PURCHASED_STEAM', scope: 2, confidence: 0.9 },
  'purchased steam': { type: 'PURCHASED_STEAM', scope: 2, confidence: 0.95 },
  heat: { type: 'PURCHASED_HEAT', scope: 2, confidence: 0.85 },
  'district heating': { type: 'PURCHASED_HEAT', scope: 2, confidence: 0.9 },
  'purchased heat': { type: 'PURCHASED_HEAT', scope: 2, confidence: 0.95 },
  cooling: { type: 'PURCHASED_COOLING', scope: 2, confidence: 0.85 },
  'district cooling': { type: 'PURCHASED_COOLING', scope: 2, confidence: 0.9 },
  'purchased cooling': { type: 'PURCHASED_COOLING', scope: 2, confidence: 0.95 },
  'chilled water': { type: 'PURCHASED_COOLING', scope: 2, confidence: 0.9 },

  // Scope 3
  'purchased goods': { type: 'PURCHASED_GOODS_SERVICES', scope: 3, confidence: 0.8 },
  procurement: { type: 'PURCHASED_GOODS_SERVICES', scope: 3, confidence: 0.8 },
  'supply chain': { type: 'PURCHASED_GOODS_SERVICES', scope: 3, confidence: 0.8 },
  'capital goods': { type: 'CAPITAL_GOODS', scope: 3, confidence: 0.85 },
  capex: { type: 'CAPITAL_GOODS', scope: 3, confidence: 0.8 },
  equipment: { type: 'CAPITAL_GOODS', scope: 3, confidence: 0.7 },
  machinery: { type: 'CAPITAL_GOODS', scope: 3, confidence: 0.7 },
  'well to tank': { type: 'FUEL_ENERGY_UPSTREAM', scope: 3, confidence: 0.9 },
  wtt: { type: 'FUEL_ENERGY_UPSTREAM', scope: 3, confidence: 0.85 },
  'transmission loss': { type: 'FUEL_ENERGY_UPSTREAM', scope: 3, confidence: 0.85 },
  'distribution loss': { type: 'FUEL_ENERGY_UPSTREAM', scope: 3, confidence: 0.85 },
  'upstream fuel': { type: 'FUEL_ENERGY_UPSTREAM', scope: 3, confidence: 0.8 },
  'inbound logistics': { type: 'UPSTREAM_TRANSPORT', scope: 3, confidence: 0.8 },
  'upstream transport': { type: 'UPSTREAM_TRANSPORT', scope: 3, confidence: 0.8 },
  'supplier transport': { type: 'UPSTREAM_TRANSPORT', scope: 3, confidence: 0.8 },
  'freight in': { type: 'UPSTREAM_TRANSPORT', scope: 3, confidence: 0.8 },
  transport: { type: 'ROAD_FREIGHT', scope: 3, confidence: 0.8 },
  'road freight': { type: 'ROAD_FREIGHT', scope: 3, confidence: 0.9 },
  'road transport': { type: 'ROAD_FREIGHT', scope: 3, confidence: 0.85 },
  freight: { type: 'ROAD_FREIGHT', scope: 3, confidence: 0.8 },
  waste: { type: 'WASTE_OPERATIONS', scope: 3, confidence: 0.8 },
  'solid waste': { type: 'WASTE_OPERATIONS', scope: 3, confidence: 0.85 },
  'hazardous waste': { type: 'WASTE_OPERATIONS', scope: 3, confidence: 0.9 },
  'waste disposal': { type: 'WASTE_OPERATIONS', scope: 3, confidence: 0.85 },
  landfill: { type: 'WASTE_OPERATIONS', scope: 3, confidence: 0.85 },
  'business travel': { type: 'BUSINESS_TRAVEL', scope: 3, confidence: 0.9 },
  'air travel': { type: 'BUSINESS_TRAVEL', scope: 3, confidence: 0.9 },
  flight: { type: 'BUSINESS_TRAVEL', scope: 3, confidence: 0.85 },
  'hotel stay': { type: 'BUSINESS_TRAVEL', scope: 3, confidence: 0.8 },
  train: { type: 'BUSINESS_TRAVEL', scope: 3, confidence: 0.8 },
  taxi: { type: 'BUSINESS_TRAVEL', scope: 3, confidence: 0.8 },
  'employee commute': { type: 'EMPLOYEE_COMMUTING', scope: 3, confidence: 0.9 },
  commuting: { type: 'EMPLOYEE_COMMUTING', scope: 3, confidence: 0.85 },
  'staff travel': { type: 'EMPLOYEE_COMMUTING', scope: 3, confidence: 0.8 },
  'work from home': { type: 'EMPLOYEE_COMMUTING', scope: 3, confidence: 0.7 },
  wfh: { type: 'EMPLOYEE_COMMUTING', scope: 3, confidence: 0.7 },
  'upstream leased assets': { type: 'UPSTREAM_LEASED_ASSETS', scope: 3, confidence: 0.8 },
  'downstream transport': { type: 'DOWNSTREAM_TRANSPORT', scope: 3, confidence: 0.85 },
  distribution: { type: 'DOWNSTREAM_TRANSPORT', scope: 3, confidence: 0.8 },
  'freight out': { type: 'DOWNSTREAM_TRANSPORT', scope: 3, confidence: 0.85 },
  delivery: { type: 'DOWNSTREAM_TRANSPORT', scope: 3, confidence: 0.8 },
  'last mile': { type: 'DOWNSTREAM_TRANSPORT', scope: 3, confidence: 0.85 },
  'product processing': { type: 'PROCESSING_SOLD_PRODUCTS', scope: 3, confidence: 0.8 },
  'product use': { type: 'USE_OF_SOLD_PRODUCTS', scope: 3, confidence: 0.8 },
  'customer use': { type: 'USE_OF_SOLD_PRODUCTS', scope: 3, confidence: 0.8 },
  'end of life': { type: 'END_OF_LIFE_TREATMENT', scope: 3, confidence: 0.85 },
  disposal: { type: 'END_OF_LIFE_TREATMENT', scope: 3, confidence: 0.8 },
  recycling: { type: 'END_OF_LIFE_TREATMENT', scope: 3, confidence: 0.8 },
  'downstream leased assets': { type: 'DOWNSTREAM_LEASED_ASSETS', scope: 3, confidence: 0.8 },
  franchise: { type: 'FRANCHISES', scope: 3, confidence: 0.85 },
  investment: { type: 'INVESTMENTS', scope: 3, confidence: 0.8 },
  'portfolio emissions': { type: 'INVESTMENTS', scope: 3, confidence: 0.8 },
  'financed emissions': { type: 'INVESTMENTS', scope: 3, confidence: 0.9 },
};

const TIME_PATTERNS = [
  /\b(?:between|from)\s+(\w+\s+\d{4})\s+(?:to|and|-)\s+(\w+\s+\d{4})\b/gi,
  /\b(?:in|during)\s+(\w+\s+\d{4})\b/gi,
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}\b/gi,
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b/gi,
  /\b\d{4}\b/g,
  /\bQ[1-4]\s+\d{4}\b/gi,
];

const QUANTITY_PARSER = /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)/g;

const FACILITY_PATTERNS = [
  // Pattern 1: "at|in|from our|the|my Pune facility" - most specific
  /\b(?:at|in|from)\s+(?:our|the|my)\s+([A-Za-z\s]+?)(?:\s+plant|\s+facility|\s+factory|\s+office|\s+site)/gi,
  // Pattern 2: "at|in Pune plant|facility" 
  /\b(?:at|in)\s+([A-Za-z\s]+?)(?:\s+plant|\s+facility|\s+factory|\s+office|\s+site)\b/gi,
  // Pattern 3: "plant|facility: Pune"
  /\b(?:plant|facility|factory|office|site)\s*[:\-]?\s*([A-Za-z\s]+?)(?:\.|,|\s+(?:in|at|for|from|$))/gi,
  // Pattern 4: City list fallback
  /\b(?:mumbai|delhi|bangalore|hyderabad|chennai|kolkata|pune|ahmedabad|surat|jaipur|lucknow|kanpur|nagpur|indore|thane|bhopal|visakhapatnam|pimpri|patna|vadodara|ghaziabad|ludhiana|agra|nashik|faridabad|meerut|rajkot|kalyan|vasai|varanasi|srinagar|aurangabad|dhanbad|amritsar|navi mumbai|allahabad|ranchi|howrah|coimbatore|jabalpur|gwalior|vijayawada|jodhpur|madurai|raipur|kota|guwahati|chandigarh|solapur|hubli|tiruchirappalli|bareilly|mysore|trivandrum|bhubaneswar|salem|mira|warangal|guntur|bhiwandi|saharanpur|gorakhpur|bikaner|amravati|noida|jamshedpur|bhilai|cuttack|kochi|bhavnagar|dehradun|durgapur|asansol|rourkela|nanded|kolhapur|ajmer|akola|gulbarga|jamnagar|uttam nagar|sangli|latur|dhule|ahmednagar|kurnool|rajahmundry|bokaro|south dumdum|bellary|patiala|gaya|bhagalpur|muzaffarpur|rohtak|shillong|panipat|durg|imphal|siliguri|hapur|ambala|bathinda|kakinada|nizamabad|kozhikode|ratlam|khandwa|davangere|bharuch|anantapur|ichalkaranji|ujjain|sangli miraj|tumkur|belgaum|malegaon|panvel|bidar|hospet|gandhidham|nadiad|sawai madhopur|eluru|tenali|nandyal|vellore|sagar|ambattur|avadi|tiruvottiyur|tiruppur|moradabad|ulhasnagar|dahanu|darbhanga|panchkula|kharagpur|nagercoil|bhusawal|ongole|pondicherry|sikar|thanjavur|rae bareli|jhansi|parbhani|bharatpur|hajipur|haldwani|chhindwara|bhimavaram|gandhinagar|alwar|gondia|santipur|habra|mathura|dharwad|pali|bijnor|sitapur|karawal nagar|beawar|panihati|kharar|damoh|barasat|uttarpara|morena|amroha|ankleshwar|nandyal|shimla|bharatpur|hindupur|sambalpur|fazilka|janjgir|sultanpur|satna|dibrugarh|veraval|bathinda|jalgaon|sasaram|pudukkottai|nandurbar|alipurduar|bongaigaon|raiganj|koraon|nagar|lakhimpur|gondia|hindupur|khargone|baran|ganganagar|damoh|nawada|purulia|jharsuguda|karauli|budaun|bahraich|mainpuri|banda|balasore|buxar|moga|hindaun|fatehpur|deoria|mahbubnagar|godhra|mahasamund|katihar|saharsa|suryapet|sidhi|mahasamund|yavatmal|palanpur|navsari|botad|ambikapur|raiganj|seoni|seoni|shahdol|mahasamund|khurja)\b/gi,
];

const SUPPLIER_PATTERNS = [
  // Pattern 1: Company names directly in text (most specific)
  /\b(indian oil|bpcl|hpcl|reliance|shell|ongc|gail|mahadiscom|tneb|mseb|tata power|adani|torrent power|cesc|bescom|mescom|hescom|gvp|tpddl|byd|ndpl)\b/gi,
  // Pattern 2: "from Indian Oil" or "by Indian Oil" or "supplier Indian Oil"
  /\b(?:from|by|supplier|vendor)\s+([A-Za-z\s&.]+?)(?:\.|,|\s+(?:for|on|dated|at|in|$))/gi,
  // Pattern 3: "supplier: Indian Oil"
  /\b(?:supplier|vendor)\s*[:\-]?\s*([A-Za-z\s&.]+)/gi,
];

const QUANTITY_UNIT_PATTERNS = [
  // Handle both Indian format (1,25,430) and plain numbers (5000)
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:litres?|liters?|l\b|kl|ml)\b/gi, unit: 'l' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:kwh|kwhr|kwhs|units?)\b/gi, unit: 'kwh' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:mwh|megawatt\s+hours?)\b/gi, unit: 'mwh' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:gwh|gigawatt\s+hours?)\b/gi, unit: 'gwh' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\b/gi, unit: 'kg' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:tonnes?|t|mt|metric\s+tons?)\b/gi, unit: 't' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:km|kilometers?|kilometres?)\b/gi, unit: 'km' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:m3|m³|cubic\s+meters?|cubic\s+metres?)\b/gi, unit: 'm3' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:scm|standard\s+cubic\s+meters?)\b/gi, unit: 'scm' },
  { regex: /(?<!\d)(\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(?:nm3|normal\s+cubic\s+meters?)\b/gi, unit: 'nm3' },
];

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[_\-\.\/\\\(\)\[\]\{\}]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseIndianNumber(str: string): number | null {
  // Handle Indian number format: 1,25,430 = 125430 (1 lakh 25 thousand 430)
  // Also handles standard format: 125,430 = 125430
  const cleaned = str.replace(/[,\s]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function extractQuantitiesWithUnits(text: string): Array<{ quantity: number; unit: string; rawText: string; confidence: number }> {
  const results: Array<{ quantity: number; unit: string; rawText: string; confidence: number }> = [];

  for (const { regex, unit } of QUANTITY_UNIT_PATTERNS) {
    let match;
    while ((match = regex.exec(text)) !== null) {
      const quantity = parseIndianNumber(match[1]);
      if (quantity !== null && quantity > 0) {
        results.push({
          quantity,
          unit,
          rawText: match[0],
          confidence: 0.85,
        });
      }
    }
  }

  return results;
}

function extractTimePeriod(text: string): { start?: string; end?: string; confidence: number } | null {
  const normalized = text.toLowerCase();

  // Check for "between X and Y" or "from X to Y"
  for (const pattern of TIME_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      if (match[1] && match[2]) {
        const start = parseDate(match[1]);
        const end = parseDate(match[2]);
        if (start && end) {
          return { start, end, confidence: 0.85 };
        }
      } else if (match[1]) {
        const date = parseDate(match[1]);
        if (date) {
          // Single month/year - assume full month
          const start = date;
          const end = new Date(new Date(date).setMonth(new Date(date).getMonth() + 1)).toISOString().split('T')[0];
          return { start, end, confidence: 0.7 };
        }
      }
    }
  }

  // Check for year only
  const yearMatch = text.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const year = parseInt(yearMatch[1], 10);
    if (year >= 2000 && year <= 2030) {
      return {
        start: `${year}-01-01`,
        end: `${year}-12-31`,
        confidence: 0.6,
      };
    }
  }

  return null;
}

function parseDate(str: string): string | null {
  const normalized = str.trim().toLowerCase();

  const formats = [
    /^(\d{4})[\/\-](\d{2})[\/\-](\d{2})$/,
    /^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/,
    /^(\d{2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i,
    /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i,
  ];

  for (const fmt of formats) {
    const match = str.match(fmt);
    if (match) {
      if (fmt.source.includes('jan|feb')) {
        const day = parseInt(match[1], 10);
        const monthStr = match[2].toLowerCase().substring(0, 3);
        const year = parseInt(match[3], 10);
        const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
        const month = months[monthStr as keyof typeof months];
        if (month && day >= 1 && day <= 31) {
          return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        }
      } else if (fmt.source.includes('jan|feb') && match.length === 3) {
        const monthStr = match[1].toLowerCase().substring(0, 3);
        const year = parseInt(match[2], 10);
        const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
        const month = months[monthStr as keyof typeof months];
        if (month) {
          return `${year}-${month.toString().padStart(2, '0')}-01`;
        }
      } else {
        const day = parseInt(match[1], 10);
        const month = parseInt(match[2], 10);
        const year = parseInt(match[3], 10);
        if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
          return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        }
      }
    }
  }

  // Try year only
  if (/^\d{4}$/.test(str)) {
    const year = parseInt(str, 10);
    if (year >= 2000 && year <= 2030) {
      return `${year}-01-01`;
    }
  }

  return null;
}

function extractFacility(text: string): { facility?: string; confidence: number } {
  for (const pattern of FACILITY_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      if (match[1]) {
        const facilityName = match[1].trim();
        // Check if the match includes a facility type suffix
        const fullMatch = match[0].toLowerCase();
        let facilityType = '';
        if (fullMatch.includes('plant')) facilityType = 'plant';
        else if (fullMatch.includes('facility')) facilityType = 'facility';
        else if (fullMatch.includes('factory')) facilityType = 'factory';
        else if (fullMatch.includes('office')) facilityType = 'office';
        else if (fullMatch.includes('site')) facilityType = 'site';
        
        return { 
          facility: facilityType ? `${facilityName} ${facilityType}` : facilityName, 
          confidence: 0.7 
        };
      }
    }
  }
  return { facility: undefined, confidence: 0 };
}

function extractSupplier(text: string): { supplier?: string; confidence: number } {
  for (const pattern of SUPPLIER_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      if (match[1]) {
        return { supplier: match[1].trim(), confidence: 0.7 };
      }
    }
  }
  return { supplier: undefined, confidence: 0 };
}

export async function parseNaturalLanguage(
  text: string,
  context?: import('./types').AIExtractionContext
): Promise<NaturalLanguageParsingResult> {
  const normalized = normalizeText(text);
  const activities: NaturalLanguageParsingResult['activities'] = [];
  const unresolvedReferences: string[] = [];

  // Extract quantities with units
  const quantities = extractQuantitiesWithUnits(text);

  // Extract time period
  const timePeriod = extractTimePeriod(text);

  // Extract facility
  const facility = extractFacility(text);

  // Extract supplier
  const supplier = extractSupplier(text);

  // Match activities
  const normalizedText = normalizeText(text);
  const matchedActivities: Array<{ type: string; scope: 1 | 2 | 3; confidence: number; keyword: string }> = [];

  for (const [keyword, info] of Object.entries(ACTIVITY_KEYWORDS)) {
    if (normalizedText.includes(keyword.toLowerCase())) {
      matchedActivities.push({
        type: info.type,
        scope: info.scope,
        confidence: info.confidence,
        keyword,
      });
    }
  }
  
  if (matchedActivities.length === 0) {
  }

  // Sort by confidence
  matchedActivities.sort((a, b) => b.confidence - a.confidence);

  // Build activities
  for (let i = 0; i < matchedActivities.length; i++) {
    const match = matchedActivities[i];
    const quantityInfo = quantities[i] || quantities[0];

    const activity = {
      activityType: match.type,
      quantity: quantityInfo?.quantity,
      unit: quantityInfo?.unit || getDefaultUnit(match.type),
      period: timePeriod || undefined,
      facilityReference: facility.facility,
      geography: 'India',
      scope: match.scope,
      confidence: match.confidence,
    };

    activities.push(activity);
  }

  // If no quantities found but activities matched, still create activities with low confidence
  if (activities.length === 0 && matchedActivities.length > 0) {
    for (const match of matchedActivities) {
      activities.push({
        activityType: match.type,
        quantity: undefined,
        unit: getDefaultUnit(match.type),
        period: timePeriod || undefined,
        facilityReference: facility.facility,
        geography: 'India',
        scope: match.scope,
        confidence: match.confidence * 0.5, // Lower confidence without quantity
      });
    }
  }

  // Extract unresolved references
  if (quantities.length > 0 && quantities.length < matchedActivities.length) {
    unresolvedReferences.push(`${matchedActivities.length - quantities.length} activities missing quantity data`);
  }

  if (!timePeriod) {
    unresolvedReferences.push('No clear time period detected');
  }

  if (!facility.facility) {
    unresolvedReferences.push('No facility reference detected');
  }

  // Calculate overall confidence
  const avgConfidence = activities.length > 0
    ? activities.reduce((sum, a) => sum + a.confidence, 0) / activities.length
    : 0;

  return {
    activities,
    unresolvedReferences,
    confidence: Math.round(avgConfidence * 100) / 100,
  };
}

function getDefaultUnit(activityType: string): string {
  const unitMap: Record<string, string> = {
    'GRID_ELECTRICITY': 'kwh',
    'GRID_ELECTRICITY_RENEWABLE': 'kwh',
    'CAPTIVE_ELECTRICITY': 'kwh',
    'DIESEL_COMBUSTION': 'l',
    'PETROL_COMBUSTION': 'l',
    'NATURAL_GAS_COMBUSTION': 'scm',
    'LPG_COMBUSTION': 'kg',
    'FUEL_OIL_COMBUSTION': 'l',
    'COAL_COMBUSTION': 'kg',
    'BIOMASS_COMBUSTION': 'kg',
    'DIESEL_MOBILE': 'l',
    'PETROL_MOBILE': 'l',
    'CNG_MOBILE': 'kg',
    'AVIATION_FUEL': 'l',
    'MARINE_FUEL': 't',
    'CAPTIVE_ELECTRICITY': 'kwh',
    'PURCHASED_STEAM': 't',
    'PURCHASED_HEAT': 'mwh',
    'PURCHASED_COOLING': 'tr',
    'REFRIGERANT_R22': 'kg',
    'REFRIGERANT_R410A': 'kg',
    'REFRIGERANT_R32': 'kg',
    'REFRIGERANT_R134A': 'kg',
    'SF6_LEAKAGE': 'kg',
    'CEMENT_PRODUCTION': 't',
    'STEEL_PRODUCTION': 't',
    'ROAD_FREIGHT': 't',
    'WASTE_DISPOSAL': 't',
    'WATER_SUPPLY': 'm3',
    'REFRIGERANT_LEAKAGE': 'kg',
  };
  return unitMap[activityType] || 'kg';
}

export function extractQuantities(text: string): Array<{ quantity: number; unit: string; rawText: string }> {
  return extractQuantitiesWithUnits(text).map(q => ({
    quantity: q.quantity,
    unit: q.unit,
    rawText: q.rawText,
  }));
}

export function extractTimeExpressions(text: string): Array<{ expression: string; parsed: { start?: string; end?: string } }> {
  const results: Array<{ expression: string; parsed: { start?: string; end?: string } }> = [];

  for (const pattern of TIME_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const expression = match[0];
      const period = extractTimePeriod(expression);
      if (period) {
        results.push({ expression, parsed: { start: period.start, end: period.end } });
      }
    }
  }

  return results;
}

export function identifyEntities(text: string): {
  activities: string[];
  quantities: string[];
  facilities: string[];
  suppliers: string[];
  timeExpressions: string[];
} {
  const normalized = text.toLowerCase();
  const activities: string[] = [];
  const facilities: string[] = [];
  const suppliers: string[] = [];
  const timeExpressions: string[] = [];

  for (const [keyword, info] of Object.entries(ACTIVITY_KEYWORDS)) {
    if (normalized.includes(keyword.toLowerCase())) {
      activities.push(info.type);
    }
  }

  const facility = extractFacility(text);
  if (facility.facility) facilities.push(facility.facility);

  const supplier = extractSupplier(text);
  if (supplier.supplier) suppliers.push(supplier.supplier);

  for (const pattern of TIME_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      timeExpressions.push(match[0]);
    }
  }

  return {
    activities: [...new Set(activities)],
    quantities: [],
    facilities,
    suppliers,
    timeExpressions: [...new Set(timeExpressions)],
  };
}

export function getActivityKeywords(): Record<string, { type: string; scope: 1 | 2 | 3; confidence: number }> {
  return ACTIVITY_KEYWORDS;
}

export { FACILITY_PATTERNS, SUPPLIER_PATTERNS };

export function addActivityKeyword(
  keyword: string,
  type: string,
  scope: 1 | 2 | 3,
  confidence: number = 0.7
): void {
  ACTIVITY_KEYWORDS[keyword.toLowerCase()] = { type, scope, confidence };
}

export function removeActivityKeyword(keyword: string): boolean {
  return delete ACTIVITY_KEYWORDS[keyword.toLowerCase()];
}