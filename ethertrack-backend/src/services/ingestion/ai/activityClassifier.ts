import {
  AIExtractedActivity,
  AIExtractionContext,
  DocumentType,
} from './types';

interface CanonicalActivity {
  code: string;
  name: string;
  scope: 1 | 2 | 3;
  category: string;
  unitGroup: 'energy' | 'volume' | 'mass' | 'distance' | 'emissions' | 'time';
  aliases: string[];
  keywords: string[];
  contextHints: string[];
  supplierHints: string[];
  unitHints: string[];
}

const ACTIVITY_TAXONOMY: CanonicalActivity[] = [
  // Scope 1 - Stationary Combustion
  {
    code: 'DIESEL_COMBUSTION',
    name: 'Diesel Combustion (Stationary)',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'volume',
    aliases: ['diesel', 'hsd', 'high speed diesel', 'diesel fuel', 'dg diesel', 'generator diesel'],
    keywords: ['diesel', 'hsd', 'high speed diesel', 'generator', 'dg set', 'backup power'],
    contextHints: ['generator', 'dg', 'backup', 'power plant', 'boiler', 'furnace'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'reliance', 'essar', 'shell', 'indian oil', 'bharat petroleum', 'hindustan petroleum'],
    unitHints: ['l', 'kl', 'litres', 'liters'],
  },
  {
    code: 'PETROL_COMBUSTION',
    name: 'Petrol/Gasoline Combustion (Stationary)',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'volume',
    aliases: ['petrol', 'gasoline', 'motor spirit', 'ms'],
    keywords: ['petrol', 'gasoline', 'motor spirit'],
    contextHints: ['generator', 'pump', 'vehicle'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'reliance'],
    unitHints: ['l', 'kl', 'litres'],
  },
  {
    code: 'NATURAL_GAS_COMBUSTION',
    name: 'Natural Gas Combustion (Stationary)',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'volume',
    aliases: ['natural gas', 'ng', 'piped natural gas', 'png', 'cng', 'compressed natural gas'],
    keywords: ['natural gas', 'piped gas', 'cng', 'png', 'gas'],
    contextHints: ['boiler', 'furnace', 'cogeneration', 'chp', 'heating'],
    supplierHints: ['gail', 'gujarat gas', 'mahanagar gas', 'indraprastha gas', 'adani gas'],
    unitHints: ['scm', 'nm3', 'm3', 'kg'],
  },
  {
    code: 'LPG_COMBUSTION',
    name: 'LPG Combustion (Stationary)',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'mass',
    aliases: ['lpg', 'liquefied petroleum gas', 'propane', 'butane'],
    keywords: ['lpg', 'liquefied petroleum gas', 'propane', 'butane', 'cylinder'],
    contextHints: ['canteen', 'kitchen', 'heating', 'forklift'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'bharat gas', 'hp gas', 'indane'],
    unitHints: ['kg', 't', 'cylinder'],
  },
  {
    code: 'FUEL_OIL_COMBUSTION',
    name: 'Fuel Oil/Furnace Oil Combustion',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'volume',
    aliases: ['fuel oil', 'fo', 'furnace oil', 'hfo', 'heavy fuel oil', 'lfo', 'light fuel oil', 'lshs'],
    keywords: ['fuel oil', 'furnace oil', 'hfo', 'lfo', 'lshs', 'boiler fuel'],
    contextHints: ['boiler', 'furnace', 'power plant', 'ship'],
    supplierHints: ['iocl', 'bpcl', 'hpcl'],
    unitHints: ['l', 'kl', 'mt', 't'],
  },
  {
    code: 'COAL_COMBUSTION',
    name: 'Coal Combustion',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'mass',
    aliases: ['coal', 'steam coal', 'thermal coal', 'bituminous coal', 'sub-bituminous coal', 'lignite'],
    keywords: ['coal', 'thermal coal', 'steam coal', 'lignite'],
    contextHints: ['power plant', 'boiler', 'cement', 'steel'],
    supplierHints: ['coal india', 'ccl', 'bcccl', 'ecl', 'mcl', 'sel', 'wcl', 'adani'],
    unitHints: ['kg', 't', 'mt', 'tonne'],
  },
  {
    code: 'BIOMASS_COMBUSTION',
    name: 'Biomass Combustion',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'mass',
    aliases: ['biomass', 'wood', 'wood chips', 'briquettes', 'pellets', 'agricultural residue', 'bagasse', 'rice husk'],
    keywords: ['biomass', 'wood', 'wood chips', 'briquettes', 'pellets', 'agricultural residue', 'bagasse', 'rice husk'],
    contextHints: ['boiler', 'cogeneration', 'sugar mill', 'paper mill'],
    supplierHints: [],
    unitHints: ['kg', 't', 'mt'],
  },
  {
    code: 'BIOGAS_COMBUSTION',
    name: 'Biogas Combustion',
    scope: 1,
    category: 'Stationary Combustion',
    unitGroup: 'volume',
    aliases: ['biogas', 'bio-gas', 'methane from biogas'],
    keywords: ['biogas', 'bio-gas', 'methane from biogas'],
    contextHints: ['anaerobic digester', 'waste treatment', 'landfill'],
    supplierHints: [],
    unitHints: ['m3', 'scm', 'nm3'],
  },

  // Scope 1 - Mobile Combustion
  {
    code: 'DIESEL_MOBILE',
    name: 'Diesel (Mobile Combustion)',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'volume',
    aliases: ['diesel mobile', 'diesel vehicle', 'diesel transport', 'hgv diesel', 'truck diesel', 'bus diesel'],
    keywords: ['vehicle', 'truck', 'bus', 'fleet', 'transport', 'logistics', 'hgv'],
    contextHints: ['fleet', 'transport', 'delivery', 'distribution'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'reliance', 'shell', 'essar'],
    unitHints: ['l', 'kl'],
  },
  {
    code: 'PETROL_MOBILE',
    name: 'Petrol (Mobile Combustion)',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'volume',
    aliases: ['petrol mobile', 'petrol vehicle', 'petrol transport', 'car petrol', 'two wheeler petrol'],
    keywords: ['car', 'bike', 'two wheeler', 'scooter', 'petrol vehicle'],
    contextHints: ['employee', 'commute', 'field', 'sales'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'reliance', 'shell'],
    unitHints: ['l'],
  },
  {
    code: 'CNG_MOBILE',
    name: 'CNG (Mobile Combustion)',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'volume',
    aliases: ['cng mobile', 'cng vehicle', 'cng transport', 'cng bus', 'cng auto'],
    keywords: ['cng vehicle', 'cng bus', 'cng auto', 'cng taxi', 'cng fleet'],
    contextHints: ['public transport', 'fleet', 'auto rickshaw'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'mahanagar gas', 'indraprastha gas'],
    unitHints: ['kg', 'scm'],
  },
  {
    code: 'AVIATION_FUEL',
    name: 'Aviation Fuel (ATF/Jet Fuel)',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'volume',
    aliases: ['atf', 'jet fuel', 'aviation turbine fuel', 'jet a1', 'avgas'],
    keywords: ['atf', 'jet fuel', 'aviation turbine fuel', 'jet a1', 'avgas'],
    contextHints: ['airline', 'airport', 'charter', 'cargo'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'shell', 'reliance'],
    unitHints: ['l', 'kl', 'litre'],
  },
  {
    code: 'MARINE_FUEL',
    name: 'Marine Fuel (Bunker)',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'mass',
    aliases: ['bunker fuel', 'vlsfo', 'lsfo', 'mgo', 'marine gas oil', 'heavy fuel oil marine', 'ifo'],
    keywords: ['bunker', 'marine fuel', 'vlsfo', 'lsfo', 'mgo', 'ship fuel'],
    contextHints: ['shipping', 'port', 'vessel', 'tanker', 'container'],
    supplierHints: ['bunker suppliers', 'shell', 'bp', 'chevron'],
    unitHints: ['t', 'mt', 'tonne'],
  },

  // Scope 1 - Fugitive Emissions
  {
    code: 'REFRIGERANT_R22',
    name: 'Refrigerant R-22 (HCFC-22)',
    scope: 1,
    category: 'Fugitive Emissions',
    unitGroup: 'mass',
    aliases: ['r22', 'r-22', 'hcfc-22', 'refrigerant r22', 'ac gas r22'],
    keywords: ['r22', 'r-22', 'hcfc', 'freon 22', 'ac gas r22'],
    contextHints: ['air conditioning', 'chiller', 'refrigeration', 'hvac'],
    supplierHints: ['refrigerant suppliers', 'chemours', 'daikin', 'honeywell'],
    unitHints: ['kg'],
  },
  {
    code: 'REFRIGERANT_R410A',
    name: 'Refrigerant R-410A',
    scope: 1,
    category: 'Fugitive Emissions',
    unitGroup: 'mass',
    aliases: ['r410a', 'r-410a', 'puron', 'refrigerant r410a', 'ac gas r410a'],
    keywords: ['r410a', 'r-410a', 'puron', 'refrigerant r410a', 'ac gas r410a'],
    contextHints: ['air conditioning', 'split ac', 'vrf', 'chiller'],
    supplierHints: ['daikin', 'carrier', 'lg', 'voltas', 'blue star'],
    unitHints: ['kg'],
  },
  {
    code: 'REFRIGERANT_R32',
    name: 'Refrigerant R-32',
    scope: 1,
    category: 'Fugitive Emissions',
    unitGroup: 'mass',
    aliases: ['r32', 'r-32', 'refrigerant r32'],
    keywords: ['r32', 'r-32', 'refrigerant r32'],
    contextHints: ['air conditioning', 'split ac', 'new refrigerant'],
    supplierHints: ['daikin', 'mitsubishi', 'panasonic'],
    unitHints: ['kg'],
  },
  {
    code: 'REFRIGERANT_R134A',
    name: 'Refrigerant R-134a',
    scope: 1,
    category: 'Fugitive Emissions',
    unitGroup: 'mass',
    aliases: ['r134a', 'r-134a', 'refrigerant r134a', 'car ac gas'],
    keywords: ['r134a', 'r-134a', 'hfc-134a', 'car ac gas'],
    contextHints: ['car ac', 'vehicle ac', 'commercial refrigeration'],
    supplierHints: ['honeywell', 'chemours', 'mexchem'],
    unitHints: ['kg'],
  },
  {
    code: 'SF6_LEAKAGE',
    name: 'SF6 Leakage',
    scope: 1,
    category: 'Fugitive Emissions',
    unitGroup: 'mass',
    aliases: ['sf6', 'sulfur hexafluoride', 'sf6 gas'],
    keywords: ['sf6', 'sulfur hexafluoride', 'sf6 gas'],
    contextHints: ['substation', 'switchgear', 'transmission', 'electrical equipment'],
    supplierHints: ['electrical equipment manufacturers'],
    unitHints: ['kg'],
  },
  {
    code: 'PFCS_LEAKAGE',
    name: 'PFCs Leakage',
    scope: 1,
    category: 'Fugitive Emissions',
    unitGroup: 'mass',
    aliases: ['pfc', 'perfluorocarbon', 'cf4', 'c2f6'],
    keywords: ['pfc', 'perfluorocarbon', 'cf4', 'c2f6'],
    contextHints: ['semiconductor', 'electronics', 'aluminum production'],
    supplierHints: [],
    unitHints: ['kg'],
  },

  // Scope 1 - Process Emissions
  {
    code: 'CEMENT_PRODUCTION',
    name: 'Cement Production (Clinker)',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['cement', 'clinker', 'cement manufacturing', 'opc', 'ppc'],
    keywords: ['cement', 'clinker', 'kiln', 'cement plant'],
    contextHints: ['cement plant', 'grinding unit', 'integrated plant'],
    supplierHints: ['ultratech', 'acc', 'ambuja', 'shree', 'dalmia', 'jk cement'],
    unitHints: ['t', 'mt', 'tonne'],
  },
  {
    code: 'STEEL_PRODUCTION',
    name: 'Steel Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['steel', 'crude steel', 'pig iron', 'dri', 'sponge iron', 'hot metal'],
    keywords: ['steel', 'crude steel', 'pig iron', 'dri', 'blast furnace', 'sinter'],
    contextHints: ['steel plant', 'integrated steel', 'mini steel'],
    supplierHints: ['tata steel', 'jsw', 'sail', 'rashtriya ispat', 'jindal'],
    unitHints: ['t', 'mt', 'tonne'],
  },
  {
    code: 'ALUMINIUM_PRODUCTION',
    name: 'Aluminium Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['aluminium', 'aluminum', 'primary aluminium', 'alumina'],
    keywords: ['aluminium', 'aluminum', 'alumina', 'smelter', 'potline'],
    contextHints: ['aluminium smelter', 'primary aluminium'],
    supplierHints: ['vedanta', 'hindalco', 'nalco', 'balco'],
    unitHints: ['t', 'mt', 'tonne'],
  },

  // Scope 2 - Purchased Electricity
  {
    code: 'GRID_ELECTRICITY',
    name: 'Grid Electricity (Purchased)',
    scope: 2,
    category: 'Purchased Electricity',
    unitGroup: 'energy',
    aliases: ['electricity', 'power', 'grid electricity', 'purchased electricity', 'eb bill', 'electricity bill'],
    keywords: ['electricity', 'power', 'grid', 'units consumed', 'consumption', 'kwh', 'kva'],
    contextHints: ['factory', 'office', 'plant', 'facility', 'discom', 'meter'],
    supplierHints: ['tneb', 'mseb', 'bseb', 'dgvcl', 'mgvcl', 'pgvcl', 'uppcl', 'hpseb', 'kseb', 'apdiscom', 'tsdiscom', 'cesc', 'bescom', 'mescom', 'hescom', 'gvp', 'tpddl', 'byd', 'ndpl', 'mahadiscom', 'torrent', 'adani electricity', 'tata power'],
    unitHints: ['kwh', 'mwh', 'units', 'kva'],
  },
  {
    code: 'GRID_ELECTRICITY_RENEWABLE',
    name: 'Grid Electricity (Renewable/Green)',
    scope: 2,
    category: 'Purchased Electricity',
    unitGroup: 'energy',
    aliases: ['green power', 'renewable electricity', 'solar power', 'wind power', 'hydro power', 'green electricity'],
    keywords: ['renewable', 'solar', 'wind', 'hydro', 'green power', 'green energy', 're certificate', 'i-rec'],
    contextHints: ['solar plant', 'wind farm', 'hydro plant', 'open access', 'group captive'],
    supplierHints: ['renewable developers', 'i-rec issuers'],
    unitHints: ['kwh', 'mwh', 'units'],
  },
  {
    code: 'CAPTIVE_ELECTRICITY',
    name: 'Captive Electricity Generation',
    scope: 2,
    category: 'Purchased Electricity',
    unitGroup: 'energy',
    aliases: ['captive power', 'captive electricity', 'own generation', 'dg set', 'captive plant'],
    keywords: ['captive', 'own generation', 'dg set', 'generator', 'cpp'],
    contextHints: ['captive power plant', 'industrial captive', 'group captive'],
    supplierHints: [],
    unitHints: ['kwh', 'mwh'],
  },

  // Scope 2 - Purchased Heat/Steam/Cooling
  {
    code: 'PURCHASED_STEAM',
    name: 'Purchased Steam',
    scope: 2,
    category: 'Purchased Heat',
    unitGroup: 'energy',
    aliases: ['steam', 'purchased steam', 'process steam'],
    keywords: ['steam', 'process steam', 'steam supply', 'boiler steam'],
    contextHints: ['industrial park', 'steam utility', 'cogeneration'],
    supplierHints: [],
    unitHints: ['t', 'kg', 'mwh'],
  },
  {
    code: 'PURCHASED_HEAT',
    name: 'Purchased Heat/District Heating',
    scope: 2,
    category: 'Purchased Heat',
    unitGroup: 'energy',
    aliases: ['heat', 'district heating', 'purchased heat', 'thermal energy'],
    keywords: ['district heating', 'heat supply', 'thermal energy'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['mwh', 'gj'],
  },
  {
    code: 'PURCHASED_COOLING',
    name: 'Purchased Cooling/District Cooling',
    scope: 2,
    category: 'Purchased Cooling',
    unitGroup: 'energy',
    aliases: ['cooling', 'district cooling', 'purchased cooling', 'chilled water'],
    keywords: ['district cooling', 'chilled water', 'cooling supply'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tr', 'kwh', 'mwh'],
  },

  // Scope 3 - Categories
  {
    code: 'PURCHASED_GOODS_SERVICES',
    name: 'Purchased Goods and Services (Cat 1)',
    scope: 3,
    category: 'Category 1: Purchased Goods and Services',
    unitGroup: 'emissions',
    aliases: ['purchased goods', 'procurement', 'supply chain emissions', 'vendor emissions', 'materials'],
    keywords: ['procurement', 'purchase', 'materials', 'raw material', 'supplier'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e', 'inr', 'usd'],
  },
  {
    code: 'CAPITAL_GOODS',
    name: 'Capital Goods (Cat 2)',
    scope: 3,
    category: 'Category 2: Capital Goods',
    unitGroup: 'emissions',
    aliases: ['capital goods', 'capex', 'equipment', 'machinery', 'plant equipment'],
    keywords: ['capital', 'capex', 'machinery', 'equipment', 'plant'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e', 'inr', 'usd'],
  },
  {
    code: 'FUEL_ENERGY_UPSTREAM',
    name: 'Fuel and Energy Related Activities (Cat 3)',
    scope: 3,
    category: 'Category 3: Fuel and Energy Related Activities',
    unitGroup: 'emissions',
    aliases: ['well to tank', 'wtt', 'transmission loss', 'distribution loss', 'upstream fuel'],
    keywords: ['well to tank', 'wtt', 'transmission', 'distribution', 'upstream'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e'],
  },
  {
    code: 'UPSTREAM_TRANSPORT',
    name: 'Upstream Transportation (Cat 4)',
    scope: 3,
    category: 'Category 4: Upstream Transportation and Distribution',
    unitGroup: 'emissions',
    aliases: ['inbound logistics', 'upstream transport', 'supplier transport', 'freight in'],
    keywords: ['inbound', 'upstream', 'supplier transport', 'freight in', 'procurement logistics'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e', 'tonne-km'],
  },
  {
    code: 'WASTE_OPERATIONS',
    name: 'Waste Generated in Operations (Cat 5)',
    scope: 3,
    category: 'Category 5: Waste Generated in Operations',
    unitGroup: 'emissions',
    aliases: ['waste disposal', 'solid waste', 'hazardous waste', 'landfill waste', 'waste management'],
    keywords: ['waste', 'landfill', 'incineration', 'recycling', 'hazardous waste', 'effluent'],
    contextHints: ['etp', 'stp', 'waste water', 'solid waste'],
    supplierHints: ['waste management companies'],
    unitHints: ['tco2e', 'kgco2e', 't', 'kg'],
  },
  {
    code: 'BUSINESS_TRAVEL',
    name: 'Business Travel (Cat 6)',
    scope: 3,
    category: 'Category 6: Business Travel',
    unitGroup: 'emissions',
    aliases: ['business travel', 'air travel', 'flight', 'hotel stay', 'train travel', 'taxi'],
    keywords: ['travel', 'flight', 'hotel', 'train', 'taxi', 'cab', 'uber', 'ola'],
    contextHints: ['business trip', 'conference', 'meeting', 'site visit'],
    supplierHints: ['airlines', 'hotels', 'travel agencies'],
    unitHints: ['tco2e', 'kgco2e', 'km', 'passenger-km'],
  },
  {
    code: 'EMPLOYEE_COMMUTING',
    name: 'Employee Commuting (Cat 7)',
    scope: 3,
    category: 'Category 7: Employee Commuting',
    unitGroup: 'emissions',
    aliases: ['employee commute', 'commuting', 'staff travel', 'work from home'],
    keywords: ['commute', 'employee travel', 'staff commute', 'wfh', 'work from home'],
    contextHints: ['office', 'remote work', 'hybrid work'],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e', 'km', 'passenger-km'],
  },
  {
    code: 'UPSTREAM_LEASED_ASSETS',
    name: 'Upstream Leased Assets (Cat 8)',
    scope: 3,
    category: 'Category 8: Upstream Leased Assets',
    unitGroup: 'emissions',
    aliases: ['leased assets', 'upstream lease'],
    keywords: ['lease', 'rental', 'leased', 'rented'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e'],
  },
  {
    code: 'DOWNSTREAM_TRANSPORT',
    name: 'Downstream Transportation (Cat 9)',
    scope: 3,
    category: 'Category 9: Downstream Transportation and Distribution',
    unitGroup: 'emissions',
    aliases: ['outbound logistics', 'downstream transport', 'distribution', 'freight out', 'delivery', 'last mile'],
    keywords: ['outbound', 'downstream', 'distribution', 'delivery', 'last mile', 'dispatch'],
    contextHints: ['warehouse', 'distribution center', 'customer delivery'],
    supplierHints: ['logistics companies', 'courier', 'transport'],
    unitHints: ['tco2e', 'kgco2e', 'tonne-km'],
  },
  {
    code: 'PROCESSING_SOLD_PRODUCTS',
    name: 'Processing of Sold Products (Cat 10)',
    scope: 3,
    category: 'Category 10: Processing of Sold Products',
    unitGroup: 'emissions',
    aliases: ['product processing', 'sold product processing'],
    keywords: ['processing', 'intermediate', 'downstream processing'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e'],
  },
  {
    code: 'USE_OF_SOLD_PRODUCTS',
    name: 'Use of Sold Products (Cat 11)',
    scope: 3,
    category: 'Category 11: Use of Sold Products',
    unitGroup: 'emissions',
    aliases: ['product use', 'sold product use', 'customer use', 'end use'],
    keywords: ['product use', 'customer use', 'end use', 'lifetime emissions'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e'],
  },
  {
    code: 'END_OF_LIFE_TREATMENT',
    name: 'End of Life Treatment (Cat 12)',
    scope: 3,
    category: 'Category 12: End of Life Treatment of Sold Products',
    unitGroup: 'emissions',
    aliases: ['end of life', 'product disposal', 'recycling', 'product eol'],
    keywords: ['disposal', 'recycling', 'end of life', 'decommissioning', 'scrap'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e', 't', 'kg'],
  },
  {
    code: 'DOWNSTREAM_LEASED_ASSETS',
    name: 'Downstream Leased Assets (Cat 13)',
    scope: 3,
    category: 'Category 13: Downstream Leased Assets',
    unitGroup: 'emissions',
    aliases: ['downstream lease', 'leased assets downstream'],
    keywords: ['lease', 'downstream lease'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e'],
  },
  {
    code: 'FRANCHISES',
    name: 'Franchises (Cat 14)',
    scope: 3,
    category: 'Category 14: Franchises',
    unitGroup: 'emissions',
    aliases: ['franchise', 'franchise emissions', 'franchisee'],
    keywords: ['franchise', 'franchisee'],
    contextHints: [],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e'],
  },
  {
    code: 'INVESTMENTS',
    name: 'Investments (Cat 15)',
    scope: 3,
    category: 'Category 15: Investments',
    unitGroup: 'emissions',
    aliases: ['investment emissions', 'portfolio emissions', 'financed emissions'],
    keywords: ['investment', 'portfolio', 'financed emissions', 'equity', 'debt'],
    contextHints: ['bank', 'financial institution', 'insurance', 'asset management'],
    supplierHints: [],
    unitHints: ['tco2e', 'kgco2e', 'inr', 'usd'],
  },

  // Additional Scope 1 - Process Emissions (Chemical Industry)
  {
    code: 'PETROCHEMICAL_PRODUCTION',
    name: 'Petrochemical Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['petrochemical', 'ethylene', 'propylene', 'btx', 'aromatics', 'olefins'],
    keywords: ['petrochemical', 'ethylene', 'propylene', 'cracker', 'naphtha cracker', 'steam cracker'],
    contextHints: ['petrochemical complex', 'cracker unit', 'steam cracker'],
    supplierHints: ['ril', 'iopl', 'hpl', 'gail', 'opl'],
    unitHints: ['t', 'mt', 'tonne'],
  },
  {
    code: 'AMMONIA_PRODUCTION',
    name: 'Ammonia Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['ammonia', 'nh3', 'fertilizer', 'urea feedstock'],
    keywords: ['ammonia', 'nh3', 'synthesis gas', 'syngas', 'haberbosch', 'fertilizer plant'],
    contextHints: ['fertilizer plant', 'ammonia plant', 'urea plant'],
    supplierHints: ['iocl', 'gnfc', 'kribhco', 'ifa', 'nfcl'],
    unitHints: ['t', 'mt', 'tonne'],
  },
  {
    code: 'NITRIC_ACID_PRODUCTION',
    name: 'Nitric Acid Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['nitric acid', 'hno3', 'ammonia oxidation'],
    keywords: ['nitric acid', 'hno3', 'ammonia oxidation', 'fertilizer'],
    contextHints: ['fertilizer plant', 'chemical plant'],
    supplierHints: ['deepak fertilizers', 'gsfc', 'gnfc', 'rcl'],
    unitHints: ['t', 'mt', 'tonne'],
  },
  {
    code: 'ADIPIIC_ACID_PRODUCTION',
    name: 'Adipic Acid Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['adipic acid', 'nylon precursor', 'hexanedioic acid'],
    keywords: ['adipic acid', 'nylon', 'nylon 66', 'hexanedioic acid'],
    contextHints: ['chemical plant', 'polymer plant'],
    supplierHints: [],
    unitHints: ['t', 'mt', 'tonne'],
  },
  {
    code: 'PETROLEUM_REFINING',
    name: 'Petroleum Refining',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'volume',
    aliases: ['refining', 'crude oil refining', 'oil refinery', 'refinery'],
    keywords: ['refining', 'crude oil', 'refinery', 'fractionation', 'cracking', 'reforming'],
    contextHints: ['oil refinery', 'petroleum refinery', 'refining complex'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'reliance', 'nrel', 'mrl', 'cpl'],
    unitHints: ['kl', 'bbl', 'barrel', 'mt'],
  },
  {
    code: 'ETHYLENE_PRODUCTION',
    name: 'Ethylene Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['ethylene', 'ethene', 'c2h4', 'ethylene plant'],
    keywords: ['ethylene', 'ethene', 'cracker', 'steam cracker', 'naphtha cracker', 'olefins'],
    contextHints: ['petrochemical', 'cracker', 'steam cracker'],
    supplierHints: ['ril', 'iopl', 'hpl', 'gail', 'opl'],
    unitHints: ['t', 'mt', 'tonne'],
  },
  {
    code: 'METHANOL_PRODUCTION',
    name: 'Methanol Production',
    scope: 1,
    category: 'Process Emissions',
    unitGroup: 'mass',
    aliases: ['methanol', 'ch3oh', 'methyl alcohol', 'syngas to methanol'],
    keywords: ['methanol', 'methyl alcohol', 'syngas', 'formaldehyde feedstock'],
    contextHints: ['chemical plant', 'methanol plant'],
    supplierHints: ['gnfc', 'daf', 'acfl', 'mpl'],
    unitHints: ['t', 'mt', 'tonne'],
  },

  // Additional Scope 1 - Mobile Combustion (Volume)
  {
    code: 'AVIATION_GASOLINE',
    name: 'Aviation Gasoline (Avgas)',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'volume',
    aliases: ['avgas', 'aviation gasoline', '100ll'],
    keywords: ['avgas', 'aviation gasoline', '100ll', 'piston aircraft'],
    contextHints: ['general aviation', 'flying club', 'training aircraft'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'shell'],
    unitHints: ['l', 'kl'],
  },
  {
    code: 'BUNKER_FUEL',
    name: 'Bunker Fuel (Marine)',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'volume',
    aliases: ['bunker', 'bunker fuel', 'marine fuel', 'hfo', 'vlsfo', 'lsfo', 'mgo', 'md0'],
    keywords: ['bunker', 'marine fuel', 'ship fuel', 'bunkering', 'vlsfo', 'lsfo', 'mgo'],
    contextHints: ['shipping', 'port', 'vessel', 'marine engine'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'shell', 'bunker suppliers'],
    unitHints: ['mt', 'kl', 'bbl'],
  },
  {
    code: 'RAIL_DIESEL',
    name: 'Railway Diesel',
    scope: 1,
    category: 'Mobile Combustion',
    unitGroup: 'volume',
    aliases: ['rail diesel', 'locomotive diesel', 'hld', 'high speed diesel rail'],
    keywords: ['rail diesel', 'locomotive', 'train diesel', 'railway fuel', 'hld'],
    contextHints: ['railway', 'locomotive', 'freight train', 'passenger train'],
    supplierHints: ['iocl', 'bpcl', 'hpcl', 'indian railways'],
    unitHints: ['kl', 'l'],
  },

  // Additional Scope 2
  {
    code: 'CAPTIVE_STEAM',
    name: 'Captive Steam Generation',
    scope: 2,
    category: 'Purchased Heat',
    unitGroup: 'energy',
    aliases: ['captive steam', 'own steam generation', 'process steam generation'],
    keywords: ['captive steam', 'own boiler', 'process steam', 'steam generation'],
    contextHints: ['captive power plant', 'industrial boiler', 'chp'],
    supplierHints: [],
    unitHints: ['t', 'kg', 'mwh'],
  },
  {
    code: 'RENEWABLE_HEAT',
    name: 'Renewable Heat (Biomass/Solar Thermal)',
    scope: 2,
    category: 'Purchased Heat',
    unitGroup: 'energy',
    aliases: ['renewable heat', 'biomass heat', 'solar thermal', 'green heat'],
    keywords: ['biomass heat', 'solar thermal', 'renewable heat', 'green heat', 'thermal renewable'],
    contextHints: ['biomass boiler', 'solar thermal plant', 'district heating'],
    supplierHints: [],
    unitHints: ['mwh', 'gj'],
  },

  // Additional Scope 3
];

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[_\-\.\/\\\(\)\[\]\{\}]/g, ' ').replace(/\s+/g, ' ').trim();
}

function calculateMatchScore(
  text: string,
  activity: CanonicalActivity,
  context?: import('./types').AIExtractionContext,
  unit?: string,
  supplier?: string
): { score: number; matchedSignals: string[] } {
  const normalized = normalizeText(text);
  let score = 0;
  const matched: string[] = [];

  // Check aliases (highest weight)
  for (const alias of activity.aliases) {
    if (normalized.includes(alias.toLowerCase())) {
      score += 0.4;
      matched.push(`alias:${alias}`);
      break;
    }
  }

  // Check keywords
  for (const keyword of activity.keywords) {
    if (normalized.includes(keyword.toLowerCase())) {
      score += 0.1;
      matched.push(`keyword:${keyword}`);
    }
  }

  // Check context hints
  for (const hint of activity.contextHints) {
    if (normalized.includes(hint.toLowerCase())) {
      score += 0.05;
      matched.push(`context:${hint}`);
    }
  }

  // Check supplier hints
  if (supplier && activity.supplierHints.length > 0) {
    for (const sh of activity.supplierHints) {
      if (supplier.toLowerCase().includes(sh.toLowerCase())) {
        score += 0.2;
        matched.push(`supplier:${sh}`);
        break;
      }
    }
  }

  // Check unit hints
  if (unit && activity.unitHints.length > 0) {
    for (const uh of activity.unitHints) {
      if (unit.toLowerCase() === uh.toLowerCase() || unit.toLowerCase().includes(uh.toLowerCase())) {
        score += 0.15;
        matched.push(`unit:${uh}`);
        break;
      }
    }
  }

  // Check unit group compatibility
  if (unit && activity.unitGroup !== 'emissions' && activity.unitGroup !== 'time') {
    const unitGroup = getUnitGroup(unit);
    if (unitGroup === activity.unitGroup) {
      score += 0.1;
      matched.push(`unitGroup:${activity.unitGroup}`);
    }
  }

  // Document type bonus
  // Could add document type specific boosts

  // Cap score at 1.0
  score = Math.min(1.0, score);

  return { score: Math.round(score * 100) / 100, matchedSignals: matched };
}

function getUnitGroup(unit: string): string {
  const normalized = unit.toLowerCase();
  if (['kwh', 'mwh', 'gwh', 'kw', 'kva', 'kvar', 'mj', 'gj'].includes(normalized)) return 'energy';
  if (['l', 'kl', 'ml', 'm3', 'scm', 'nm3', 'cu m', 'cum'].includes(normalized)) return 'volume';
  if (['kg', 't', 'mt', 'tonne', 'lb'].includes(normalized)) return 'mass';
  if (['km', 'm', 'cm', 'mm', 'mi'].includes(normalized)) return 'distance';
  if (['tco2e', 'kgco2e'].includes(normalized)) return 'emissions';
  return 'unknown';
}

export async function classifyActivities(
  activities: AIExtractedActivity[],
  context?: import('./types').AIExtractionContext
): Promise<AIExtractedActivity[]> {
  const classified: AIExtractedActivity[] = [];

  for (const activity of activities) {
    const text = activity.documentProvenance.rawTextSnippet || '';
    const unit = String(activity.reconstructedActivity.fields.unit?.value || '');
    const supplier = String(activity.reconstructedActivity.fields.supplier?.value || '');

    let bestMatch: { activity: CanonicalActivity; score: number; signals: string[] } | null = null;

    for (const canonical of ACTIVITY_TAXONOMY) {
      const { score, matchedSignals } = calculateMatchScore(text, canonical, undefined, unit, supplier);

      if (score > (bestMatch?.score || 0)) {
        bestMatch = { activity: canonical, score, signals: matchedSignals };
      }
    }

    // ACTIVITY CLASSIFICATION HARDENING: Stricter confidence thresholds
    const HIGH_CONFIDENCE_THRESHOLD = 0.75;  // Only classify with high confidence
    const AMBIGUITY_THRESHOLD = 0.15;        // Ambiguity if top-2 within 0.15
    const MINIMUM_CLASSIFICATION_THRESHOLD = 0.4;  // Below this = REVIEW_REQUIRED

    if (bestMatch && bestMatch.score > HIGH_CONFIDENCE_THRESHOLD) {
      // Check for ambiguity
      let secondBestScore = 0;
      for (const canonical of ACTIVITY_TAXONOMY) {
        if (canonical.code === bestMatch.activity.code) continue;
        const { score } = calculateMatchScore(text, canonical, undefined, unit, supplier);
        if (score > secondBestScore) {
          secondBestScore = score;
        }
      }

      const isAmbiguous = (bestMatch.score - secondBestScore) < AMBIGUITY_THRESHOLD;

      if (isAmbiguous) {
        // Ambiguous - route to review
        activity.classification = {
          activityType: 'AMBIGUOUS_ACTIVITY',
          scope: activity.reconstructedActivity.fields.scope?.value as 1 | 2 | 3 || 1,
          category: 'Ambiguous',
          confidence: bestMatch.score,
          alternatives: getAlternatives(bestMatch.activity, ACTIVITY_TAXONOMY, text, unit, supplier).slice(0, 3),
          ambiguityReason: `Top-2 activities within ${AMBIGUITY_THRESHOLD} confidence (${bestMatch.score.toFixed(2)} vs ${secondBestScore.toFixed(2)})`
        };

        activity.reconstructedActivity.fields.activityType = {
          value: 'AMBIGUOUS_ACTIVITY',
          confidence: bestMatch.score,
          source: { rawText: text.substring(0, 500), extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: true,
          normalizationDetails: `Ambiguous: ${bestMatch.activity.code} vs alternatives`,
        };
      } else {
        // High confidence classification
        activity.classification = {
          activityType: bestMatch.activity.code,
          scope: bestMatch.activity.scope,
          category: bestMatch.activity.category,
          confidence: bestMatch.score,
          alternatives: getAlternatives(bestMatch.activity, ACTIVITY_TAXONOMY, text, unit, supplier).slice(0, 3),
        };

        // Update activity type in reconstructed fields
        activity.reconstructedActivity.fields.activityType = {
          value: bestMatch.activity.code,
          confidence: bestMatch.score,
          source: { rawText: text.substring(0, 500), extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: true,
          normalizationDetails: `Classified as ${bestMatch.activity.code} (${bestMatch.signals.join(', ')})`,
        };
      }
    } else if (bestMatch && bestMatch.score >= MINIMUM_CLASSIFICATION_THRESHOLD) {
      // Medium confidence - route to review
      activity.classification = {
        activityType: bestMatch.activity.code,
        scope: bestMatch.activity.scope,
        category: bestMatch.activity.category,
        confidence: bestMatch.score,
        alternatives: getAlternatives(bestMatch.activity, ACTIVITY_TAXONOMY, text, unit, supplier).slice(0, 3),
        reviewReason: `Medium confidence (${bestMatch.score.toFixed(2)}) - below high confidence threshold`
      };

      activity.reconstructedActivity.fields.activityType = {
        value: bestMatch.activity.code,
        confidence: bestMatch.score,
        source: { rawText: text.substring(0, 500), extractionMethod: 'AI' },
        extractionMethod: 'AI',
        normalized: true,
        normalizationDetails: `Classified as ${bestMatch.activity.code} with medium confidence`,
      };
    } else {
      // No confident match - route to review
      activity.classification = {
        activityType: 'UNKNOWN_ACTIVITY',
        scope: activity.reconstructedActivity.fields.scope?.value as 1 | 2 | 3 || 1,
        category: 'Unknown',
        confidence: bestMatch?.score || 0.1,
        alternatives: getAlternatives(bestMatch?.activity || ACTIVITY_TAXONOMY[0], ACTIVITY_TAXONOMY, text, unit, supplier).slice(0, 3),
        reviewReason: `Low classification confidence (${(bestMatch?.score || 0).toFixed(2)}) - below minimum threshold`
      };

      activity.reconstructedActivity.fields.activityType = {
        value: 'UNKNOWN_ACTIVITY',
        confidence: bestMatch?.score || 0.1,
        source: { rawText: text, extractionMethod: 'AI' },
        extractionMethod: 'AI',
        normalized: false,
      };
    }

    classified.push(activity);
  }

  return classified;
}

function getAlternatives(
  matched: CanonicalActivity,
  allActivities: CanonicalActivity[],
  text: string,
  unit: string,
  supplier: string
): { activityType: string; confidence: number }[] {
  const alternatives: { activityType: string; confidence: number }[] = [];

  for (const activity of allActivities) {
    if (activity.code === matched.code) continue;

    const { score } = calculateMatchScore(text, activity, undefined, unit, supplier);
    if (score > 0.25) {
      alternatives.push({ activityType: activity.code, confidence: score });
    }
  }

  alternatives.sort((a, b) => b.confidence - a.confidence);
  return alternatives;
}

export function getActivityTaxonomy(): CanonicalActivity[] {
  return [...ACTIVITY_TAXONOMY];
}

export function findActivityByCode(code: string): CanonicalActivity | undefined {
  return ACTIVITY_TAXONOMY.find(a => a.code === code);
}

export function getActivitiesByScope(scope: 1 | 2 | 3): CanonicalActivity[] {
  return ACTIVITY_TAXONOMY.filter(a => a.scope === scope);
}

export function getActivitiesByUnitGroup(unitGroup: string): CanonicalActivity[] {
  return ACTIVITY_TAXONOMY.filter(a => a.unitGroup === unitGroup);
}

export function getActivityHierarchy(code: string): {
  scope: 1 | 2 | 3;
  category: string;
  activity: string;
} | null {
  const activity = ACTIVITY_TAXONOMY.find(a => a.code === code);
  if (!activity) return null;

  return {
    scope: activity.scope,
    category: activity.category,
    activity: activity.code,
  };
}

export function validateActivityScopeCategory(
  activityType: string,
  scope: 1 | 2 | 3,
  category: string
): { valid: boolean; expectedScope?: 1 | 2 | 3; expectedCategory?: string } {
  const activity = ACTIVITY_TAXONOMY.find(a => a.code === activityType);
  if (!activity) {
    return { valid: false };
  }

  const valid = activity.scope === scope && activity.category === category;
  return {
    valid,
    expectedScope: activity.scope,
    expectedCategory: activity.category,
  };
}

/**
 * ADVISORY CLASSIFICATION - Does NOT override model extraction
 * Returns classifier predictions for comparison/review routing
 */
export async function classifyActivitiesAdvisory(
  activities: AIExtractedActivity[],
  context?: import('./types').AIExtractionContext
): Promise<Array<{ activityId: string; predictedType: string; confidence: number; agreement: boolean }>> {
  const predictions: Array<{ activityId: string; predictedType: string; confidence: number; agreement: boolean }> = [];

  for (const activity of activities) {
    const text = activity.documentProvenance.rawTextSnippet || '';
    const unit = String(activity.reconstructedActivity.fields.unit?.value || '');
    const supplier = String(activity.reconstructedActivity.fields.supplier?.value || '');
    const modelPrediction = activity.classification.activityType;

    let bestMatch: { activity: CanonicalActivity; score: number; signals: string[] } | null = null;

    for (const canonical of ACTIVITY_TAXONOMY) {
      const { score, matchedSignals } = calculateMatchScore(text, canonical, undefined, unit, supplier);

      if (score > (bestMatch?.score || 0)) {
        bestMatch = { activity: canonical, score, signals: matchedSignals };
      }
    }

    const classifierPrediction = bestMatch?.activity.code || 'UNKNOWN_ACTIVITY';
    const classifierConfidence = bestMatch?.score || 0;
    const agreement = modelPrediction === classifierPrediction;

    predictions.push({
      activityId: activity.activityId,
      predictedType: classifierPrediction,
      confidence: classifierConfidence,
      agreement,
    });
  }

  return predictions;
}

export { calculateMatchScore };