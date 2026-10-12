import 'dotenv/config';
import { CategoryResolutionService } from './src/services/categoryResolutionService.ts';

async function check() {
  try {
    await CategoryResolutionService.initialize();
    
    const tests = [
      { 
        description: 'Electricity bill from MSEDCL for 125430 kWh', 
        unit: 'kWh', 
        supplier: 'MSEDCL', 
        geography: 'IN',
        scope: 2 
      },
      { 
        description: 'Diesel invoice from IOCL for 2450 L', 
        unit: 'L', 
        supplier: 'IOCL', 
        geography: 'IN',
        scope: 1 
      },
      { 
        description: 'Air travel Mumbai to Delhi 1150 km', 
        unit: 'km', 
        supplier: 'Air India', 
        geography: 'IN',
        scope: 3 
      },
      { 
        description: 'Freight transport 25 tonnes over 1420 km', 
        unit: 'tkm', 
        supplier: 'TCI', 
        geography: 'IN',
        scope: 3 
      },
      { 
        description: 'LPG cylinder refill 190 kg', 
        unit: 'kg', 
        supplier: 'IOCL', 
        geography: 'IN',
        scope: 1 
      },
    ];
    
    console.log('=== Category Resolution Test ===\n');
    
    for (const test of tests) {
      try {
        const result = await CategoryResolutionService.resolveCategory({
          activityDescription: test.description,
          unit: test.unit,
          supplier: test.supplier,
          geography: test.geography,
          scope: test.scope,
        });
        
        console.log(`\n${test.description.substring(0, 60)}...`);
        console.log(`  Result: ${result.success ? 'SUCCESS' : 'FAILED'} - ${result.categoryCode || result.error}`);
        console.log(`  Category: ${result.categoryName} (${result.categoryCode})`);
        console.log(`  Scope: ${result.ghgScope}, Category: ${result.ghgCategory}`);
        console.log(`  Confidence: ${(result.confidence * 100).toFixed(1)}%`);
        console.log(`  Method: ${result.resolutionMethod}`);
        console.log(`  Evidence: ${result.evidence}`);
        if (result.alternatives && result.alternatives.length > 0) {
          console.log(`  Alternatives: ${result.alternatives.map(a => `${a.categoryCode} (${(a.confidence*100).toFixed(0)}%)`).join(', ')}`);
        }
      } catch (e) {
        console.error(`Error: ${e.message}`);
      }
    }
  } catch(e) { console.error(e); }
}

check();