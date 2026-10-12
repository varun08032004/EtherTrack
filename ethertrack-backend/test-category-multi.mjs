import { CategoryResolutionService } from './src/services/categoryResolutionService.ts';
await CategoryResolutionService.initialize();

const testCases = [
  { activityDescription: 'electricity consumption', unit: 'kWh', supplier: 'MSEDCL', geography: 'IN', scope: 2 },
  { activityDescription: 'diesel fuel', unit: 'L', supplier: 'IOCL', geography: 'IN', scope: 1 },
  { activityDescription: 'natural gas', unit: 'SCM', supplier: 'GAIL', geography: 'IN', scope: 1 },
  { activityDescription: 'LPG cylinder', unit: 'kg', supplier: 'BPCL', geography: 'IN', scope: 1 },
  { activityDescription: 'coal', unit: 'tonne', supplier: 'CIL', geography: 'IN', scope: 1 },
  { activityDescription: 'freight transport', unit: 'tkm', supplier: 'TCI', geography: 'IN', scope: 3 },
  { activityDescription: 'air travel', unit: 'km', supplier: 'IndiGo', geography: 'IN', scope: 3 },
  { activityDescription: 'rail travel', unit: 'pkm', supplier: 'IRCTC', geography: 'IN', scope: 3 },
  { activityDescription: 'waste landfill', unit: 'tonne', supplier: 'Ramky', geography: 'IN', scope: 3 },
  { activityDescription: 'refrigerant R410A', unit: 'kg', supplier: 'Daikin', geography: 'IN', scope: 1 },
  { activityDescription: 'steam purchase', unit: 'tonne', supplier: 'Steam Supply Co', geography: 'IN', scope: 2 },
  { activityDescription: 'office supplies', unit: 'kg', supplier: 'Stationery World', geography: 'IN', scope: 3 },
];

for (const tc of testCases) {
  const result = await CategoryResolutionService.resolveCategory(tc);
  console.log(`\nInput: ${tc.activityDescription} (${tc.unit}) - Supplier: ${tc.supplier}, Scope: ${tc.scope}`);
  console.log(`  Result: ${result.categoryCode} (${result.confidence.toFixed(2)}) - ${result.resolutionMethod}`);
  if (result.evidence) console.log(`  Evidence: ${result.evidence}`);
}