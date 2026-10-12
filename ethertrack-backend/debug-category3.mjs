import 'dotenv/config';
import { CategoryResolutionService } from './src/services/categoryResolutionService.ts';

async function check() {
  try {
    await CategoryResolutionService.initialize();
    
    // Check what mappings are loaded
    const mappings = CategoryResolutionService.getMappings();
    console.log('Total mappings:', mappings.length);
    
    // Check PURCHASED_ELECTRICITY specifically
    const purchasedElec = CategoryResolutionService.getMapping('PURCHASED_ELECTRICITY');
    console.log('\nPURCHASED_ELECTRICITY mapping:', purchasedElec ? 'FOUND' : 'NOT FOUND');
    if (purchasedElec) {
      console.log('  aliases:', purchasedElec.aliases);
      console.log('  keywords:', purchasedElec.keywords);
      console.log('  unitPatterns:', purchasedElec.unitPatterns);
      console.log('  supplierPatterns:', purchasedElec.supplierPatterns);
      console.log('  ghgScope:', purchasedElec.ghgScope);
    }
    
    // Check what the text looks like
    const testText = 'Electricity bill from MSEDCL for 125430 kWh'.toLowerCase();
    console.log('\nTest text:', testText);
    
    // Test matching manually
    if (CategoryResolutionService.getMapping('PURCHASED_ELECTRICITY')) {
      const mapping = CategoryResolutionService.getMapping('PURCHASED_ELECTRICITY');
      console.log('\nManual check for PURCHASED_ELECTRICITY:');
      console.log('  aliases:', mapping.aliases);
      console.log('  keywords:', mapping.keywords);
      console.log('  unitPatterns:', mapping.unitPatterns);
      console.log('  supplierPatterns:', mapping.supplierPatterns);
      console.log('  ghgScope:', mapping.ghgScope);
      
      const text = 'Electricity bill from MSEDCL for 125430 kWh'.toLowerCase();
      let score = 0;
      
      for (const alias of mapping.aliases) {
        if (text.includes(alias.toLowerCase())) {
          console.log(`  alias match: "${alias}"`);
        }
      }
      for (const keyword of mapping.keywords) {
        if (text.includes(keyword.toLowerCase())) {
          console.log(`  keyword match: "${keyword}"`);
        }
      }
      for (const pattern of mapping.unitPatterns) {
        if (text.includes(pattern.toLowerCase())) {
          console.log(`  unit pattern match: "${pattern}"`);
        }
      }
      for (const pattern of mapping.supplierPatterns) {
        if (text.includes(pattern.toLowerCase())) {
          console.log(`  supplier pattern match: "${pattern}"`);
        }
      }
    }
  } catch(e) { console.error(e); }
}

check();