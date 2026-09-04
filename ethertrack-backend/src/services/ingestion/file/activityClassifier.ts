import { ActivityCandidate } from './types';

const ACTIVITY_TAXONOMY: Array<{ 
  canonical: string; 
  aliases: string[]; 
  scope: 1 | 2 | 3;
  category: string;
  unitGroup: string;
}> = [
  // Scope 1 - Stationary Combustion
  { canonical: 'Diesel', aliases: ['diesel', 'hsd', 'high speed diesel', 'diesel fuel', 'dg diesel', 'generator diesel'], scope: 1, category: 'Stationary Combustion', unitGroup: 'volume' },
  { canonical: 'Petrol', aliases: ['petrol', 'gasoline', 'motor spirit', 'ms'], scope: 1, category: 'Stationary Combustion', unitGroup: 'volume' },
  { canonical: 'Natural Gas', aliases: ['natural gas', 'ng', 'piped natural gas', 'png', 'cng', 'compressed natural gas'], scope: 1, category: 'Stationary Combustion', unitGroup: 'gasVolume' },
  { canonical: 'LPG', aliases: ['lpg', 'liquefied petroleum gas', 'propane', 'butane'], scope: 1, category: 'Stationary Combustion', unitGroup: 'mass' },
  { canonical: 'Fuel Oil', aliases: ['fuel oil', 'fo', 'heavy fuel oil', 'hfo', 'light fuel oil', 'lfo', 'furnace oil'], scope: 1, category: 'Stationary Combustion', unitGroup: 'volume' },
  { canonical: 'Kerosene', aliases: ['kerosene', 'sko', 'superior kerosene', 'aviation turbine fuel', 'atf', 'jet fuel'], scope: 1, category: 'Stationary Combustion', unitGroup: 'volume' },
  { canonical: 'Coal', aliases: ['coal', 'steam coal', 'thermal coal', 'bituminous coal', 'sub-bituminous coal', 'lignite'], scope: 1, category: 'Stationary Combustion', unitGroup: 'mass' },
  { canonical: 'Biomass', aliases: ['biomass', 'wood', 'wood chips', 'briquettes', 'pellets', 'agricultural residue', 'bagasse', 'rice husk'], scope: 1, category: 'Stationary Combustion', unitGroup: 'mass' },
  { canonical: 'Biogas', aliases: ['biogas', 'bio-gas', 'methane from biogas'], scope: 1, category: 'Stationary Combustion', unitGroup: 'gasVolume' },

  // Scope 1 - Mobile Combustion
  { canonical: 'Diesel (Mobile)', aliases: ['diesel mobile', 'diesel vehicle', 'diesel transport', 'hgv diesel', 'truck diesel', 'bus diesel'], scope: 1, category: 'Mobile Combustion', unitGroup: 'volume' },
  { canonical: 'Petrol (Mobile)', aliases: ['petrol mobile', 'petrol vehicle', 'petrol transport', 'car petrol', 'two wheeler petrol'], scope: 1, category: 'Mobile Combustion', unitGroup: 'volume' },
  { canonical: 'CNG (Mobile)', aliases: ['cng mobile', 'cng vehicle', 'cng transport', 'cng bus', 'cng auto'], scope: 1, category: 'Mobile Combustion', unitGroup: 'gasVolume' },
  { canonical: 'LPG (Mobile)', aliases: ['lpg mobile', 'lpg vehicle', 'auto lpg'], scope: 1, category: 'Mobile Combustion', unitGroup: 'mass' },
  { canonical: 'Aviation Fuel', aliases: ['atf', 'jet fuel', 'aviation turbine fuel', 'jet a1', 'avgas'], scope: 1, category: 'Mobile Combustion', unitGroup: 'volume' },
  { canonical: 'Marine Fuel', aliases: ['marine fuel', 'bunker fuel', 'heavy fuel oil marine', 'vlsfo', 'lsfo', 'mgo'], scope: 1, category: 'Mobile Combustion', unitGroup: 'mass' },

  // Scope 1 - Fugitive Emissions
  { canonical: 'Refrigerant R-22', aliases: ['r22', 'r-22', 'hcfc-22', 'refrigerant r22', 'ac gas r22'], scope: 1, category: 'Fugitive Emissions', unitGroup: 'mass' },
  { canonical: 'Refrigerant R-410A', aliases: ['r410a', 'r-410a', 'puron', 'refrigerant r410a', 'ac gas r410a'], scope: 1, category: 'Fugitive Emissions', unitGroup: 'mass' },
  { canonical: 'Refrigerant R-32', aliases: ['r32', 'r-32', 'refrigerant r32'], scope: 1, category: 'Fugitive Emissions', unitGroup: 'mass' },
  { canonical: 'Refrigerant R-134a', aliases: ['r134a', 'r-134a', 'refrigerant r134a', 'car ac gas'], scope: 1, category: 'Fugitive Emissions', unitGroup: 'mass' },
  { canonical: 'SF6', aliases: ['sf6', 'sulfur hexafluoride', 'sf6 gas'], scope: 1, category: 'Fugitive Emissions', unitGroup: 'mass' },
  { canonical: 'PFCs', aliases: ['pfc', 'perfluorocarbon', 'cf4', 'c2f6'], scope: 1, category: 'Fugitive Emissions', unitGroup: 'mass' },

  // Scope 1 - Process Emissions
  { canonical: 'Cement Production', aliases: ['cement', 'clinker', 'cement manufacturing'], scope: 1, category: 'Process Emissions', unitGroup: 'mass' },
  { canonical: 'Lime Production', aliases: ['lime', 'quicklime', 'hydrated lime'], scope: 1, category: 'Process Emissions', unitGroup: 'mass' },
  { canonical: 'Ammonia Production', aliases: ['ammonia', 'nh3 production'], scope: 1, category: 'Process Emissions', unitGroup: 'mass' },
  { canonical: 'Nitric Acid Production', aliases: ['nitric acid', 'hno3 production'], scope: 1, category: 'Process Emissions', unitGroup: 'mass' },
  { canonical: 'Steel Production', aliases: ['steel', 'crude steel', 'pig iron', 'direct reduced iron'], scope: 1, category: 'Process Emissions', unitGroup: 'mass' },
  { canonical: 'Aluminium Production', aliases: ['aluminium', 'aluminum', 'primary aluminium'], scope: 1, category: 'Process Emissions', unitGroup: 'mass' },

  // Scope 2 - Purchased Electricity
  { canonical: 'Electricity', aliases: ['electricity', 'power', 'electrical energy', 'grid electricity', 'purchased electricity', 'eb bill', 'electricity bill'], scope: 2, category: 'Purchased Electricity', unitGroup: 'energy' },
  { canonical: 'Electricity (Renewable)', aliases: ['renewable electricity', 'green power', 'solar power', 'wind power', 'hydro power', 'green electricity'], scope: 2, category: 'Purchased Electricity', unitGroup: 'energy' },
  { canonical: 'Electricity (Captive)', aliases: ['captive power', 'captive electricity', 'own generation'], scope: 2, category: 'Purchased Electricity', unitGroup: 'energy' },

  // Scope 2 - Purchased Heat/Steam/Cooling
  { canonical: 'Purchased Steam', aliases: ['steam', 'purchased steam', 'process steam'], scope: 2, category: 'Purchased Heat', unitGroup: 'energy' },
  { canonical: 'Purchased Heat', aliases: ['heat', 'district heating', 'purchased heat', 'thermal energy'], scope: 2, category: 'Purchased Heat', unitGroup: 'energy' },
  { canonical: 'Purchased Cooling', aliases: ['cooling', 'district cooling', 'purchased cooling', 'chilled water'], scope: 2, category: 'Purchased Cooling', unitGroup: 'energy' },

  // Scope 3 - Categories
  { canonical: 'Purchased Goods and Services', aliases: ['purchased goods', 'procurement', 'supply chain', 'vendor emissions'], scope: 3, category: 'Category 1', unitGroup: 'spend' },
  { canonical: 'Capital Goods', aliases: ['capital goods', 'capex', 'equipment purchase', 'machinery'], scope: 3, category: 'Category 2', unitGroup: 'spend' },
  { canonical: 'Fuel and Energy Related Activities', aliases: ['well to tank', 'wtt', 'transmission loss', 'distribution loss', 'upstream fuel'], scope: 3, category: 'Category 3', unitGroup: 'energy' },
  { canonical: 'Upstream Transportation', aliases: ['inbound logistics', 'upstream transport', 'supplier transport', 'freight in'], scope: 3, category: 'Category 4', unitGroup: 'distance' },
  { canonical: 'Waste Generated in Operations', aliases: ['waste', 'solid waste', 'hazardous waste', 'waste disposal', 'landfill'], scope: 3, category: 'Category 5', unitGroup: 'mass' },
  { canonical: 'Business Travel', aliases: ['business travel', 'air travel', 'flight', 'hotel stay', 'train travel', 'taxi'], scope: 3, category: 'Category 6', unitGroup: 'distance' },
  { canonical: 'Employee Commuting', aliases: ['employee commute', 'commuting', 'staff travel', 'work from home'], scope: 3, category: 'Category 7', unitGroup: 'distance' },
  { canonical: 'Upstream Leased Assets', aliases: ['leased assets', 'upstream lease'], scope: 3, category: 'Category 8', unitGroup: 'energy' },
  { canonical: 'Downstream Transportation', aliases: ['outbound logistics', 'downstream transport', 'distribution', 'freight out', 'delivery'], scope: 3, category: 'Category 9', unitGroup: 'distance' },
  { canonical: 'Processing of Sold Products', aliases: ['product processing', 'sold product processing'], scope: 3, category: 'Category 10', unitGroup: 'mass' },
  { canonical: 'Use of Sold Products', aliases: ['product use', 'sold product use', 'customer use'], scope: 3, category: 'Category 11', unitGroup: 'energy' },
  { canonical: 'End of Life Treatment', aliases: ['end of life', 'product disposal', 'recycling', 'product eol'], scope: 3, category: 'Category 12', unitGroup: 'mass' },
  { canonical: 'Downstream Leased Assets', aliases: ['downstream lease', 'leased assets downstream'], scope: 3, category: 'Category 13', unitGroup: 'energy' },
  { canonical: 'Franchises', aliases: ['franchise', 'franchise emissions'], scope: 3, category: 'Category 14', unitGroup: 'energy' },
  { canonical: 'Investments', aliases: ['investment', 'portfolio emissions', 'financed emissions'], scope: 3, category: 'Category 15', unitGroup: 'spend' },
];

function normalizeForMatch(str: string): string {
  return str
    .toLowerCase()
    .replace(/[_\-\s\/\(\)\[\]\.]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function levenshtein(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

export function classifyActivity(
  input: string,
  context?: { scope?: 1 | 2 | 3; unitGroup?: string }
): ActivityCandidate[] {
  const normInput = normalizeForMatch(input);
  const results: ActivityCandidate[] = [];

  for (const activity of ACTIVITY_TAXONOMY) {
    let bestScore = 0;
    let matchedAlias = '';

    // Check canonical name
    const canonScore = calculateSimilarity(normInput, normalizeForMatch(activity.canonical));
    if (canonScore > bestScore) {
      bestScore = canonScore;
      matchedAlias = activity.canonical;
    }

    // Check aliases
    for (const alias of activity.aliases) {
      const aliasScore = calculateSimilarity(normInput, normalizeForMatch(alias));
      if (aliasScore > bestScore) {
        bestScore = aliasScore;
        matchedAlias = alias;
      }
    }

    // Boost score if scope matches
    if (context?.scope && activity.scope === context.scope) {
      bestScore = Math.min(1.0, bestScore + 0.1);
    }

    // Boost score if unit group matches
    if (context?.unitGroup && activity.unitGroup === context.unitGroup) {
      bestScore = Math.min(1.0, bestScore + 0.05);
    }

    if (bestScore > 0.4) {
      results.push({
        activityType: activity.canonical,
        confidence: bestScore,
        matchedAlias,
        alternatives: []
      });
    }
  }

  // Sort by confidence descending
  results.sort((a, b) => b.confidence - a.confidence);

  // Add alternatives to top candidate
  if (results.length > 1) {
    results[0].alternatives = results.slice(1, 4).map(r => ({
      activityType: r.activityType,
      confidence: r.confidence
    }));
  }

  return results.slice(0, 5);
}

function calculateSimilarity(a: string, b: string): number {
  if (a === b) return 1.0;
  if (a.includes(b) || b.includes(a)) return 0.9;
  
  const dist = levenshtein(a, b);
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  return 1 - dist / maxLen;
}

export function getActivityTaxonomy() {
  return ACTIVITY_TAXONOMY;
}

export function findActivityByCanonical(canonical: string) {
  return ACTIVITY_TAXONOMY.find(a => a.canonical === canonical);
}

export function getActivitiesByScope(scope: 1 | 2 | 3) {
  return ACTIVITY_TAXONOMY.filter(a => a.scope === scope);
}

export function getActivitiesByUnitGroup(unitGroup: string) {
  return ACTIVITY_TAXONOMY.filter(a => a.unitGroup === unitGroup);
}