import 'dotenv/config';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';

const TEST_ACTIVITIES = [
  {
    name: 'Electricity',
    canonicalType: 'GRID_ELECTRICITY',
    rawActivity: 'electricity',
    category: 'Purchased Electricity',
    scope: 2,
    quantity: 12500,
    unit: 'kWh',
    activityDate: '2024-08-15',
    facility: 'Pune Plant',
    supplier: 'MSEDCL',
    documentText: 'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/08/2024\nBilling Period: 01/08/2024 - 31/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant',
    expectedFactorCode: 'IN-GRID-AVG-2024',
  },
  {
    name: 'Diesel',
    canonicalType: 'DIESEL_COMBUSTION',
    rawActivity: 'diesel',
    category: 'Stationary Combustion',
    scope: 1,
    quantity: 2400,
    unit: 'L',
    activityDate: '2024-08-15',
    facility: 'Ambattur, Chennai',
    supplier: 'IOCL',
    documentText: 'Invoice No: IOCL-2024-001\nSupplier: IOCL\nDate: 15/08/2024\nProduct: High Speed Diesel\nQuantity: 2,400 L\nRate: ₹92.50/L\nTotal: ₹222,000\nDelivery: Factory Gate, Ambattur, Chennai',
    expectedFactorCode: 'IN-DIESEL-HSD-STATIONARY-2024',
  },
  {
    name: 'Freight',
    canonicalType: 'UPSTREAM_TRANSPORT',
    rawActivity: 'freight',
    category: 'Upstream Transportation',
    scope: 3,
    quantity: 150,
    unit: 'tkm',
    activityDate: '2024-08-15',
    facility: 'Pune Plant',
    supplier: 'Blue Dart Express Ltd',
    documentText: 'Consignment Note: BD-2024-08-001\nCarrier: Blue Dart Express Ltd\nDate: 15-Aug-2024\nFrom: Mumbai Warehouse\nTo: Pune Plant\nShipments: 1\nWeight: 500 kg\nDistance: 150 km\nService: Express Surface',
    expectedFactorCode: 'IN-ROAD-FREIGHT-HGV-2024',
  },
];

async function main() {
  const engine = new (await import('../../services/activityNormalizationService')).ActivityNormalizationEngine();
  await engine.initialize();
  
  for (const act of TEST_ACTIVITIES) {
    console.log(`\n=== Testing ${act.name} ===`);
    const result = await engine.normalize({
      date: act.activityDate,
      activity: act.rawActivity,
      quantity: act.quantity,
      unit: act.unit,
      scope: act.scope,
      category: act.category,
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'ESTIMATED',
      evidenceIds: [],
      facilityId: act.facility,
      assetId: '',
      emissionSourceId: '',
      buId: '',
      periodId: '',
      methodologyVersionId: '',
      factorVersionId: '',
      factorCode: '',
      geography: 'INDIA',
      sector: 'ALL',
      calculationMethod: 'ACTIVITY_FACTOR',
      formulaId: 'ACTIVITY_FACTOR_V1',
      formulaVersion: '1.0.0',
      metadata: {},
      requestedBy: 'manual-entry',
      requestedAt: new Date().toISOString()
    });
    
    console.log(`Success: ${result.success}`);
    if (!result.success) {
      console.log('Errors:', result.errors);
    } else {
      console.log(`Activity: ${result.activity?.activityType}`);
      console.log(`Unit: ${result.activity?.normalizedUnit}`);
    }
  }
}

main().catch(console.error).finally(() => process.exit(0));