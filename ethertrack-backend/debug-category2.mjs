import 'dotenv/config';
import { CategoryResolutionService } from './src/services/categoryResolutionService.ts';

async function check() {
  try {
    await CategoryResolutionService.initialize();
    
    // Test single case with debug
    const result = await CategoryResolutionService.resolveCategory({
      activityDescription: 'Electricity bill from MSEDCL for 125430 kWh',
      unit: 'kWh',
      supplier: 'MSEDCL',
      geography: 'IN',
      scope: 2
    });
    
    console.log('Result:', JSON.stringify(result, null, 2));
    
    // Debug: check what mappings are loaded
    const mappings = CategoryResolutionService.getMappings();
    console.log('\nTotal mappings:', mappings.length);
    const electricityMappings = CategoryResolutionService.getMappings().filter(m => m.categoryCode.includes('ELECTRIC') || m.categoryCode.includes('POWER'));
    console.log('Electricity-related mappings:', electricityMappings.map(m => m.categoryCode));
    
    // Check PURCHASED_ELECTRICITY specifically
    const purchasedElec = CategoryResolutionService.getMapping('PURCHASED_ELECTRICITY');
    console.log('\nPURCHASED_ELECTRICITY mapping:', purchasedElec ? 'FOUND' : 'NOT FOUND');
    if (purchasedElec) {
      console.log('  aliases:', purchasedElec.aliases);
      console.log('  keywords count:', purchasedElec.keywords.length);
      console.log('  unitPatterns:', purchasedElec.unitPatterns);
      console.log('  supplierPatterns:', purchasedElec.supplierPatterns);
      console.log('  ghgScope:', purchasedElec.ghgScope);
    }
  } catch(e) { console.error(e); }
}

check();