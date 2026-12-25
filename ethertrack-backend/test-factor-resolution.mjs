import { CachedFactorResolutionService } from './src/services/cachedFactorResolutionService.js';
import { FactorResolutionService } from './src/services/factorResolutionService.js';
import 'dotenv/config';

async function testFactorResolution() {
  console.log('Testing FactorResolutionService directly...\n');
  
  // Clear cache first
  CachedFactorResolutionService.clearCache();
  
  const testCases = [
    {
      name: 'Electricity (GRID_ELECTRICITY)',
      input: {
        activityType: 'GRID_ELECTRICITY',
        unit: 'kWh',
        geography: 'INDIA',
        scope: 2,
        calculationDate: '2024-01-31',
        methodologyVersion: '2015',
      }
    },
    {
      name: 'Diesel (DIESEL_COMBUSTION)',
      input: {
        activityType: 'DIESEL_COMBUSTION',
        unit: 'L',
        geography: 'INDIA',
        scope: 1,
        calculationDate: '2024-01-15',
        methodologyVersion: '2015',
      }
    },
    {
      name: 'Air Travel (BUSINESS_TRAVEL_AIR)',
      input: {
        activityType: 'BUSINESS_TRAVEL_AIR',
        unit: 'pkm',
        geography: 'INDIA',
        scope: 3,
        calculationDate: '2024-01-10',
        methodologyVersion: '2015',
      }
    },
    {
      name: 'LPG (LPG_COMBUSTION)',
      input: {
        activityType: 'LPG_COMBUSTION',
        unit: 'kg',
        geography: 'INDIA',
        scope: 1,
        calculationDate: '2024-04-15',
        methodologyVersion: '2015',
      }
    },
  ];
  
  console.log('=== Testing CachedFactorResolutionService ===\n');
  for (const testCase of testCases) {
    console.log(`\n--- ${testCase.name} ---`);
    console.log('Input:', JSON.stringify(testCase.input, null, 2));
    
    try {
      const result = await CachedFactorResolutionService.resolveFactor(testCase.input);
      console.log('Result:', JSON.stringify(result, null, 2));
    } catch (error) {
      console.error('Error:', error.message);
    }
  }
  
  console.log('\n=== Testing FactorResolutionService directly (bypassing cache) ===\n');
  
  // Test FactorResolutionService directly
  for (const testCase of testCases) {
    console.log(`\n--- ${testCase.name} (direct) ---`);
    try {
      const result = await FactorResolutionService.resolveFactor(testCase.input);
      console.log('Result:', JSON.stringify(result, null, 2));
    } catch (error) {
      console.error('Error:', error.message);
    }
  }
}

testFactorResolution().catch(console.error);