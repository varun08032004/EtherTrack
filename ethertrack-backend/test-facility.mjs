import 'dotenv/config';
import { FacilityResolutionService } from './src/services/facilityResolutionService.ts';

const testCases = [
  { extractedName: 'Pune Manufacturing Plant', organizationId: '00000000-0000-0000-0000-000000000001', geography: 'IN' },
  { extractedName: 'Pune Plant', organizationId: '00000000-0000-0000-0000-000000000001', geography: 'IN' },
  { extractedName: 'PUNE PLANT', organizationId: '00000000-0000-0000-0000-000000000001', geography: 'IN' },
  { extractedName: 'Pune Mfg Plant', organizationId: '00000000-0000-0000-0000-000000000001', geography: 'IN' },
  { extractedName: 'Chennai Plant', organizationId: '00000000-0000-0000-0000-000000000001', geography: 'IN' },
  { extractedName: 'Chennai Works', organizationId: '00000000-0000-0000-0000-000000000001', geography: 'IN' },
];

for (const tc of testCases) {
  const result = await FacilityResolutionService.resolveFacility(tc);
  console.log(`\nInput: ${tc.extractedName}`);
  console.log(`  Success: ${result.success}`);
  if (result.success) {
    console.log(`  Facility: ${result.facility?.name} (${result.facility?.code})`);
    console.log(`  Method: ${result.facility?.resolutionMethod}`);
    console.log(`  Confidence: ${result.facility?.confidence}`);
  } else {
    console.log(`  Error: ${result.error} (${result.errorCode})`);
    if (result.ambiguityDetails) {
      console.log(`  Candidates: ${JSON.stringify(result.ambiguityDetails.candidates, null, 2)}`);
    }
  }
}