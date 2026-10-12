import { CategoryResolutionService } from './src/services/categoryResolutionService.ts';
await CategoryResolutionService.initialize();
const result = await CategoryResolutionService.resolveCategory({
  activityDescription: 'electricity consumption',
  unit: 'kWh',
  supplier: 'MSEDCL',
  geography: 'IN',
  scope: 2
});
console.log('Result:', JSON.stringify(result, null, 2));