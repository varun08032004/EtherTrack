import 'dotenv/config';
import { GHGLedgerService } from '../../../src/services/ghgLedgerService.js';
import { Decimal } from 'decimal.js';

async function main() {
  console.log('Testing direct ledger posting...');
  
  try {
    const result = await GHGLedgerService.postCalculation({
      calculationId: '7548da7d-0c0f-4b45-9b9e-81c53c9fbeaf',
      organizationId: '00000000-0000-0000-0000-000000000001',
      facilityId: null,
      sourceType: 'API',
      sourceJobId: null,
      sourceRowNumber: null,
      reportingPeriodId: null,
      activityDate: '2024-06-14',
      ghgScope: 2,
      scope3Category: null,
      canonicalActivityType: 'PURCHASED_ELECTRICITY',
      emissionCategory: 'Purchased Electricity',
      geography: 'INDIA',
      originalQuantity: new Decimal('1000'),
      originalUnit: 'kWh',
      normalizedQuantity: new Decimal('1000'),
      normalizedUnit: 'kWh',
      unitConversion: null,
      factorId: '52f1a6c6-9072-46d8-960a-f2d7d298f92c',
      factorVersionId: 'f4605f01-1d66-4f3b-be55-6a9c5ae7a623',
      factorCode: 'ELEC_GRID_IN_CEA_2024',
      factorValue: new Decimal('0.000727'),
      factorUnitNumerator: 'tCO2',
      factorUnitDenominator: 'kWh',
      factorGeography: 'INDIA',
      factorMethodology: 'GHG_PROTOCOL_CORPORATE',
      factorEffectiveFrom: '2024-03-31',
      factorSource: 'CEA_V20_0',
      factorGwpBasis: 'GWP100',
      factorUncertaintyPct: new Decimal('5'),
      calculationMethod: 'ACTIVITY_FACTOR',
      engineVersion: '4.0.0',
      formulaId: 'ACTIVITY_FACTOR_V1',
      formulaVersion: '1.0.0',
      co2e: new Decimal('0.727'),
      ghgGas: 'CO2',
      co2eBasis: 'GWP100',
      uncertaintyPct: new Decimal('5'),
      gasBreakdown: null,
      allocationMethod: null,
      allocationFactor: null,
      allocationBasis: null,
      calculationHash: '8af70a131da82811f9359d9d78326391ebd260fbb701022266091966ee00e489',
      inputHash: '9f3ff8cebac2c158fe1366408aed02eb8446f47cf448ff70bf12ac9570ba5a8d',
      provenanceHash: null,
      calculationDetails: {
        provenance: {
          engine: {
            formulaId: 'ACTIVITY_FACTOR_V1',
            engineVersion: '4.0.0',
            formulaVersion: '1.0.0',
            calculationMethod: 'ACTIVITY_FACTOR'
          },
          factor: {
            region: null,
            sector: 'ALL',
            source: 'CEA_V20_0',
            factorId: '52f1a6c6-9072-46d8-960a-f2d7d298f92c',
            gwpBasis: 'IPCC AR6 GWP100',
            geography: 'INDIA',
            publisher: 'Central Electricity Authority (India)',
            factorCode: 'ELEC_GRID_IN_CEA_2024',
            effectiveTo: null,
            factorValue: '0.000727',
            methodology: 'GHG_PROTOCOL_CORPORATE',
            effectiveFrom: '2024-03-31T18:30:00.000Z',
            qualityRating: 'HIGH',
            sourceVersion: 'V20.0',
            unitNumerator: 'tCO2',
            uncertaintyPct: 5,
            factorVersionId: 'f4605f01-1d66-4f3b-be55-6a9c5ae7a623',
            unitDenominator: 'kWh',
            methodologyVersion: '2015'
          },
          methodology: {
            formulaId: 'ACTIVITY_FACTOR_V1',
            standardBody: 'GHG_PROTOCOL',
            methodologyId: 'GHG_PROTOCOL_CORPORATE',
            formulaVersion: '1.0.0',
            calculationMethod: 'ACTIVITY_FACTOR',
            methodologyVersion: '2015'
          },
          calculatedAt: '2026-09-02T18:57:21.012Z',
          calculatedBy: 'system',
          unitConversion: null
        }
      },
      state: 'POSTED',
      postedBy: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
    });
    
    console.log('Result:', result);
  } catch (error) {
    console.error('Error:', error);
  }
}

main().catch(console.error);