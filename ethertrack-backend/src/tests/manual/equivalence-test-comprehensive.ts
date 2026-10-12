import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { ManualEntryAdapter } from '../../services/ingestion/manualEntryAdapter';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';

process.env.AI_MOCK_PROVIDER = 'true';

interface TestCase {
  name: string;
  activityType: string;
  manualInputs: Array<{
    quantity: number;
    unit: string;
    activityDate: string;
    scope: 1 | 2 | 3;
    ghgpCategory: string;
    supplier?: string;
    facility?: string;
    description: string;
  }>;
  documentTexts: Array<{
    text: string;
    expectedActivityType: string;
    expectedQuantity: number;
    expectedUnit: string;
    description: string;
  }>;
}

const COMPREHENSIVE_TEST_CASES: TestCase[] = [
  {
    name: 'Electricity Consumption',
    activityType: 'GRID_ELECTRICITY',
    rawActivity: 'electricity',
    manualInputs: [
      { quantity: 12500, unit: 'kWh', activityDate: '2024-01-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'MSEDCL', facility: 'Pune Plant', description: 'Standard monthly bill' },
      { quantity: 50000, unit: 'kWh', activityDate: '2024-02-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'TATA Power', facility: 'Mumbai HQ', description: 'High consumption month' },
      { quantity: 1250, unit: 'MWh', activityDate: '2024-03-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'BESCOM', facility: 'Bangalore DC', description: 'MWh unit test' },
      { quantity: 75000, unit: 'units', activityDate: '2024-04-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'KSEB', facility: 'Kochi Plant', description: 'Units (kWh alias) test' },
      { quantity: 2500000, unit: 'Wh', activityDate: '2024-05-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'CESCO', facility: 'Chennai Facility', description: 'Wh unit test' },
    ],
    documentTexts: [
      { text: 'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/01/2024\nBilling Period: 01/01/2024 - 31/01/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant', expectedActivityType: 'GRID_ELECTRICITY', expectedQuantity: 12500, expectedUnit: 'kWh', description: 'Standard kWh bill' },
      { text: 'Invoice No: TATA-2024-002\nSupplier: TATA Power\nDate: 15/02/2024\nBilling Period: 01/02/2024 - 29/02/2024\nConsumption: 50,000 kWh\nFacility: Mumbai HQ', expectedActivityType: 'GRID_ELECTRICITY', expectedQuantity: 50000, expectedUnit: 'kWh', description: 'High volume bill' },
      { text: 'Invoice No: BESCOM-2024-003\nSupplier: BESCOM\nDate: 15/03/2024\nBilling Period: 01/03/2024 - 31/03/2024\nConsumption: 1,250 MWh\nFacility: Bangalore DC', expectedActivityType: 'GRID_ELECTRICITY', expectedQuantity: 1250000, expectedUnit: 'kWh', description: 'MWh converts to kWh' },
      { text: 'Invoice No: KSEB-2024-004\nSupplier: KSEB\nDate: 15/04/2024\nBilling Period: 01/04/2024 - 30/04/2024\nConsumption: 75,000 units\nFacility: Kochi Plant', expectedActivityType: 'GRID_ELECTRICITY', expectedQuantity: 75000, expectedUnit: 'kWh', description: 'Units alias' },
      { text: 'Invoice No: CESCO-2024-005\nSupplier: CESCO\nDate: 15/05/2024\nBilling Period: 01/05/2024 - 31/05/2024\nConsumption: 2,500,000 Wh\nFacility: Chennai Facility', expectedActivityType: 'GRID_ELECTRICITY', expectedQuantity: 2500, expectedUnit: 'kWh', description: 'Wh converts to kWh' },
    ],
  },
  {
    name: 'Diesel Combustion',
    activityType: 'DIESEL_COMBUSTION',
    rawActivity: 'diesel',
    manualInputs: [
      { quantity: 2400, unit: 'L', activityDate: '2024-01-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'IOCL', facility: 'Ambattur, Chennai', description: 'Standard diesel delivery' },
      { quantity: 50000, unit: 'L', activityDate: '2024-02-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'BPCL', facility: 'Mumbai Refinery', description: 'Bulk diesel' },
      { quantity: 50, unit: 'kL', activityDate: '2024-03-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'HPCL', facility: 'Delhi Depot', description: 'kL unit test' },
      { quantity: 1200000, unit: 'ml', activityDate: '2024-04-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'Shell', facility: 'Pune Plant', description: 'ml unit test' },
      { quantity: 100, unit: 'drums', activityDate: '2024-05-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'IOCL', facility: 'Kolkata Terminal', description: 'Drums (200L each) test' },
    ],
    documentTexts: [
      { text: 'Invoice No: IOCL-2024-001\nSupplier: IOCL\nDate: 15/01/2024\nProduct: High Speed Diesel\nQuantity: 2,400 L\nRate: 92.50/L\nTotal: 222,000\nDelivery: Factory Gate, Ambattur, Chennai', expectedActivityType: 'DIESEL_COMBUSTION', expectedQuantity: 2400, expectedUnit: 'L', description: 'Standard L invoice' },
      { text: 'Invoice No: BPCL-2024-002\nSupplier: BPCL\nDate: 15/02/2024\nProduct: HSD\nQuantity: 50,000 L\nRate: 91.00/L\nTotal: 4,550,000\nDelivery: Mumbai Refinery Gate', expectedActivityType: 'DIESEL_COMBUSTION', expectedQuantity: 50000, expectedUnit: 'L', description: 'Bulk L invoice' },
      { text: 'Invoice No: HPCL-2024-003\nSupplier: HPCL\nDate: 15/03/2024\nProduct: Diesel\nQuantity: 50 kL\nRate: 92,000/kL\nTotal: 4,600,000\nDelivery: Delhi Depot', expectedActivityType: 'DIESEL_COMBUSTION', expectedQuantity: 50000, expectedUnit: 'L', description: 'kL converts to L' },
      { text: 'Invoice No: SHELL-2024-004\nSupplier: Shell\nDate: 15/04/2024\nProduct: Diesel\nQuantity: 1,200,000 ml\nRate: 0.092/ml\nTotal: 110,400\nDelivery: Pune Plant', expectedActivityType: 'DIESEL_COMBUSTION', expectedQuantity: 1200, expectedUnit: 'L', description: 'ml converts to L' },
      { text: 'Invoice No: IOCL-2024-005\nSupplier: IOCL\nDate: 15/05/2024\nProduct: HSD\nQuantity: 100 drums\nRate: 18,500/drum\nTotal: 1,850,000\nDelivery: Kolkata Terminal', expectedActivityType: 'DIESEL_COMBUSTION', expectedQuantity: 20000, expectedUnit: 'L', description: '100 drums = 20,000 L' },
    ],
  },
  {
    name: 'Petrol Combustion',
    activityType: 'PETROL_COMBUSTION',
    rawActivity: 'petrol',
    manualInputs: [
      { quantity: 5000, unit: 'L', activityDate: '2024-01-20', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'IOCL', facility: 'Gurgaon Plant', description: 'Petrol generator fuel' },
      { quantity: 10, unit: 'kL', activityDate: '2024-02-20', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'BPCL', facility: 'Noida Facility', description: 'Bulk petrol kL' },
    ],
    documentTexts: [
      { text: 'Invoice No: IOCL-2024-010\nSupplier: IOCL\nDate: 20/01/2024\nProduct: Petrol (MS)\nQuantity: 5,000 L\nRate: 95.00/L\nTotal: 475,000\nDelivery: Gurgaon Plant', expectedActivityType: 'PETROL_COMBUSTION', expectedQuantity: 5000, expectedUnit: 'L', description: 'Petrol L invoice' },
      { text: 'Invoice No: BPCL-2024-011\nSupplier: BPCL\nDate: 20/02/2024\nProduct: Motor Spirit\nQuantity: 10 kL\nRate: 95,000/kL\nTotal: 950,000\nDelivery: Noida Facility', expectedActivityType: 'PETROL_COMBUSTION', expectedQuantity: 10000, expectedUnit: 'L', description: 'Petrol kL converts to L' },
    ],
  },
  {
    name: 'LPG Combustion',
    activityType: 'LPG_COMBUSTION',
    rawActivity: 'lpg',
    manualInputs: [
      { quantity: 1900, unit: 'kg', activityDate: '2024-01-25', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'IOCL', facility: 'Chennai Kitchen', description: 'Commercial LPG cylinders' },
      { quantity: 50, unit: 'cylinders', activityDate: '2024-02-25', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'BPCL', facility: 'Mumbai Canteen', description: 'LPG cylinders (19kg each)' },
      { quantity: 1000, unit: 'kg', activityDate: '2024-03-25', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'HPCL', facility: 'Delhi Hostel', description: 'Bulk LPG kg' },
    ],
    documentTexts: [
      { text: 'Invoice No: IOCL-2024-020\nSupplier: IOCL\nDate: 25/01/2024\nProduct: LPG Commercial\nQuantity: 1,900 kg\nRate: 85.00/kg\nTotal: 161,500\nDelivery: Chennai Kitchen', expectedActivityType: 'LPG_COMBUSTION', expectedQuantity: 1900, expectedUnit: 'kg', description: 'LPG kg invoice' },
      { text: 'Invoice No: BPCL-2024-021\nSupplier: BPCL\nDate: 25/02/2024\nProduct: LPG 19kg Cylinder\nQuantity: 50 cylinders\nRate: 1,615/cylinder\nTotal: 80,750\nDelivery: Mumbai Canteen', expectedActivityType: 'LPG_COMBUSTION', expectedQuantity: 950, expectedUnit: 'kg', description: '50 cylinders = 950 kg' },
      { text: 'Invoice No: HPCL-2024-022\nSupplier: HPCL\nDate: 25/03/2024\nProduct: LPG Bulk\nQuantity: 1,000 kg\nRate: 84.00/kg\nTotal: 84,000\nDelivery: Delhi Hostel', expectedActivityType: 'LPG_COMBUSTION', expectedQuantity: 1000, expectedUnit: 'kg', description: 'Bulk LPG kg' },
    ],
  },
  {
    name: 'Natural Gas Combustion',
    activityType: 'NATURAL_GAS_COMBUSTION',
    rawActivity: 'natural gas',
    manualInputs: [
      { quantity: 50000, unit: 'SCM', activityDate: '2024-01-10', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'GAIL', facility: 'Gujarat Plant', description: 'PNG supply SCM' },
      { quantity: 50000, unit: 'Nm3', activityDate: '2024-02-10', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'IGL', facility: 'Delhi Factory', description: 'Nm3 unit test' },
      { quantity: 50000, unit: 'm3', activityDate: '2024-03-10', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'MGL', facility: 'Mumbai Plant', description: 'm3 unit test' },
    ],
    documentTexts: [
      { text: 'Invoice No: GAIL-2024-001\nSupplier: GAIL\nDate: 10/01/2024\nProduct: Piped Natural Gas\nQuantity: 50,000 SCM\nRate: 45/SCM\nTotal: 2,250,000\nDelivery: Gujarat Plant', expectedActivityType: 'NATURAL_GAS_COMBUSTION', expectedQuantity: 50000, expectedUnit: 'SCM', description: 'PNG SCM invoice' },
      { text: 'Invoice No: IGL-2024-002\nSupplier: IGL\nDate: 10/02/2024\nProduct: Natural Gas\nQuantity: 50,000 Nm3\nRate: 44/Nm3\nTotal: 2,200,000\nDelivery: Delhi Factory', expectedActivityType: 'NATURAL_GAS_COMBUSTION', expectedQuantity: 50000, expectedUnit: 'Nm3', description: 'Nm3 invoice' },
      { text: 'Invoice No: MGL-2024-003\nSupplier: MGL\nDate: 10/03/2024\nProduct: PNG\nQuantity: 50,000 m3\nRate: 46/m3\nTotal: 2,300,000\nDelivery: Mumbai Plant', expectedActivityType: 'NATURAL_GAS_COMBUSTION', expectedQuantity: 50000, expectedUnit: 'm3', description: 'm3 invoice' },
    ],
  },
  {
    name: 'Freight Transport',
    activityType: 'UPSTREAM_TRANSPORT',
    rawActivity: 'upstream transport',
    manualInputs: [
      { quantity: 1, unit: 'shipment', activityDate: '2024-01-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'Blue Dart Express Ltd', facility: 'Pune Plant', description: 'Single shipment' },
      { quantity: 25, unit: 'shipments', activityDate: '2024-02-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'Delhivery', facility: 'Bangalore Warehouse', description: 'Multiple shipments' },
      { quantity: 100, unit: 'tonne-km', activityDate: '2024-03-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'VRL Logistics', facility: 'Chennai Port', description: 'Tonne-km based' },
      { quantity: 500, unit: 'km', activityDate: '2024-04-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'Gati Ltd', facility: 'Hyderabad Hub', description: 'Distance based' },
    ],
    documentTexts: [
      { text: 'Consignment Note: BD-2024-01-001\nCarrier: Blue Dart Express Ltd\nDate: 15/01/2024\nFrom: Mumbai Warehouse\nTo: Pune Plant\nShipments: 1\nWeight: 500 kg\nDistance: 150 km\nService: Express Surface', expectedActivityType: 'UPSTREAM_TRANSPORT', expectedQuantity: 1, expectedUnit: 'shipment', description: 'Single shipment' },
      { text: 'Consignment Note: DLV-2024-02-001\nCarrier: Delhivery\nDate: 15/02/2024\nFrom: Chennai Hub\nTo: Bangalore Warehouse\nShipments: 25\nTotal Weight: 12,500 kg\nAvg Distance: 350 km\nService: Surface', expectedActivityType: 'UPSTREAM_TRANSPORT', expectedQuantity: 25, expectedUnit: 'shipments', description: 'Multiple shipments' },
      { text: 'Freight Bill: VRL-2024-03-001\nCarrier: VRL Logistics\nDate: 15/03/2024\nFrom: Chennai Port\nTo: Hyderabad\nWeight: 20 tonne\nDistance: 500 km\nTonne-km: 10,000\nService: FTL', expectedActivityType: 'UPSTREAM_TRANSPORT', expectedQuantity: 10000, expectedUnit: 'tonne-km', description: 'Tonne-km based' },
      { text: 'Waybill: GATI-2024-04-001\nCarrier: Gati Ltd\nDate: 15/04/2024\nFrom: Hyderabad Hub\nTo: Vijayawada\nDistance: 500 km\nVehicle: 20ft Container\nService: Part Load', expectedActivityType: 'UPSTREAM_TRANSPORT', expectedQuantity: 500, expectedUnit: 'km', description: 'Distance based' },
    ],
  },
  {
    name: 'Business Air Travel',
    activityType: 'BUSINESS_TRAVEL_AIR',
    rawActivity: 'air travel',
    manualInputs: [
      { quantity: 1150, unit: 'km', activityDate: '2024-01-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'Air India', facility: 'Mumbai to Delhi', description: 'Domestic flight' },
      { quantity: 7200, unit: 'km', activityDate: '2024-02-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'Emirates', facility: 'Mumbai to Dubai', description: 'International short-haul' },
      { quantity: 14000, unit: 'km', activityDate: '2024-03-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'British Airways', facility: 'Mumbai to London', description: 'International long-haul' },
      { quantity: 500, unit: 'km', activityDate: '2024-04-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'IndiGo', facility: 'Bangalore to Chennai', description: 'Short domestic' },
    ],
    documentTexts: [
      { text: 'Ticket No: AI-2024-01-001\nAirline: Air India\nDate: 10/01/2024\nFrom: Mumbai (BOM)\nTo: Delhi (DEL)\nDistance: 1,150 km\nClass: Economy\nPassenger: John Doe', expectedActivityType: 'BUSINESS_TRAVEL_AIR', expectedQuantity: 1150, expectedUnit: 'km', description: 'Domestic flight' },
      { text: 'Ticket No: EK-2024-02-001\nAirline: Emirates\nDate: 10/02/2024\nFrom: Mumbai (BOM)\nTo: Dubai (DXB)\nDistance: 7,200 km\nClass: Business\nPassenger: Jane Smith', expectedActivityType: 'BUSINESS_TRAVEL_AIR', expectedQuantity: 7200, expectedUnit: 'km', description: 'International short-haul' },
      { text: 'Ticket No: BA-2024-03-001\nAirline: British Airways\nDate: 10/03/2024\nFrom: Mumbai (BOM)\nTo: London (LHR)\nDistance: 14,000 km\nClass: Economy\nPassenger: Bob Wilson', expectedActivityType: 'BUSINESS_TRAVEL_AIR', expectedQuantity: 14000, expectedUnit: 'km', description: 'International long-haul' },
      { text: 'Ticket No: 6E-2024-04-001\nAirline: IndiGo\nDate: 10/04/2024\nFrom: Bangalore (BLR)\nTo: Chennai (MAA)\nDistance: 500 km\nClass: Economy\nPassenger: Alice Brown', expectedActivityType: 'BUSINESS_TRAVEL_AIR', expectedQuantity: 500, expectedUnit: 'km', description: 'Short domestic' },
    ],
  },
  {
    name: 'Waste Disposal',
    activityType: 'WASTE_DISPOSAL',
    rawActivity: 'waste',
    manualInputs: [
      { quantity: 500, unit: 'L', activityDate: '2024-01-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Hazardous Waste Management Ltd', facility: 'Pune', description: 'Hazardous liquid waste' },
      { quantity: 10000, unit: 'kg', activityDate: '2024-02-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Eco Waste Solutions', facility: 'Mumbai', description: 'Solid waste tonnes' },
      { quantity: 25, unit: 'tonnes', activityDate: '2024-03-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Green Earth Recycling', facility: 'Bangalore', description: 'Tonnes unit' },
      { quantity: 50000, unit: 'L', activityDate: '2024-04-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Clean Water Treatment', facility: 'Chennai', description: 'Large volume liquid' },
    ],
    documentTexts: [
      { text: 'Manifest No: HWM-2024-001\nTransporter: Hazardous Waste Management Ltd\nDate: 05/01/2024\nWaste Type: Hazardous Liquid\nQuantity: 500 L\nFrom: Plot 42, MIDC Pune\nTo: TSDF Facility, Mumbai\nCategory: Schedule I Waste', expectedActivityType: 'WASTE_DISPOSAL', expectedQuantity: 500, expectedUnit: 'L', description: 'Hazardous liquid L' },
      { text: 'Manifest No: EWS-2024-002\nTransporter: Eco Waste Solutions\nDate: 05/02/2024\nWaste Type: Industrial Solid Waste\nQuantity: 10,000 kg\nFrom: MIDC Mumbai\nTo: Landfill Site, Navi Mumbai\nCategory: Non-Hazardous', expectedActivityType: 'WASTE_DISPOSAL', expectedQuantity: 10000, expectedUnit: 'kg', description: 'Solid waste kg' },
      { text: 'Manifest No: GER-2024-003\nTransporter: Green Earth Recycling\nDate: 05/03/2024\nWaste Type: Construction Debris\nQuantity: 25 tonnes\nFrom: Whitefield, Bangalore\nTo: Recycling Facility\nCategory: C&D Waste', expectedActivityType: 'WASTE_DISPOSAL', expectedQuantity: 25000, expectedUnit: 'kg', description: 'Tonnes converts to kg' },
      { text: 'Manifest No: CWT-2024-004\nTransporter: Clean Water Treatment\nDate: 05/04/2024\nWaste Type: Treated Effluent\nQuantity: 50,000 L\nFrom: SIPCOT, Chennai\nTo: CETP, Gummidipoondi\nCategory: Treated Water', expectedActivityType: 'WASTE_DISPOSAL', expectedQuantity: 50000, expectedUnit: 'L', description: 'Large liquid volume' },
    ],
  },
  {
    name: 'Employee Commuting',
    activityType: 'EMPLOYEE_COMMUTING',
    rawActivity: 'employee commute',
    manualInputs: [
      { quantity: 15000, unit: 'km', activityDate: '2024-01-31', scope: 3, ghgpCategory: 'Employee Commuting', supplier: 'Company Bus', facility: 'Pune Office', description: 'Monthly bus commute' },
      { quantity: 5000, unit: 'km', activityDate: '2024-02-29', scope: 3, ghgpCategory: 'Employee Commuting', supplier: 'Metro Rail', facility: 'Bangalore Office', description: 'Monthly metro commute' },
      { quantity: 20000, unit: 'km', activityDate: '2024-03-31', scope: 3, ghgpCategory: 'Employee Commuting', supplier: 'Car Pool', facility: 'Mumbai Office', description: 'Monthly carpool' },
    ],
    documentTexts: [
      { text: 'Commute Report: CB-2024-01\nProvider: Company Bus Service\nPeriod: Jan 2024\nEmployees: 50\nTotal Distance: 15,000 km\nRoute: Residential Areas to Pune Office\nVehicle: 2x 40-seater Buses', expectedActivityType: 'EMPLOYEE_COMMUTING', expectedQuantity: 15000, expectedUnit: 'km', description: 'Company bus commute' },
      { text: 'Commute Report: MR-2024-02\nProvider: Bangalore Metro\nPeriod: Feb 2024\nEmployees: 30\nTotal Distance: 5,000 km\nRoute: Various Stations to Office\nMode: Metro Rail', expectedActivityType: 'EMPLOYEE_COMMUTING', expectedQuantity: 5000, expectedUnit: 'km', description: 'Metro commute' },
      { text: 'Commute Report: CP-2024-03\nProvider: Car Pool Program\nPeriod: Mar 2024\nEmployees: 20\nTotal Distance: 20,000 km\nRoute: Suburbs to Mumbai Office\nMode: Shared Cars', expectedActivityType: 'EMPLOYEE_COMMUTING', expectedQuantity: 20000, expectedUnit: 'km', description: 'Carpool commute' },
    ],
  },
  {
    name: 'Refrigerant Leakage',
    activityType: 'REFRIGERANT_R410A',
    rawActivity: 'refrigerant r410a',
    manualInputs: [
      { quantity: 25, unit: 'kg', activityDate: '2024-01-15', scope: 1, ghgpCategory: 'Fugitive Emissions', supplier: 'CoolTech Services', facility: 'Mumbai DC', description: 'R-410A top-up' },
      { quantity: 10, unit: 'kg', activityDate: '2024-02-15', scope: 1, ghgpCategory: 'Fugitive Emissions', supplier: 'Arctic Cooling', facility: 'Delhi Office', description: 'R-32 recharge' },
      { quantity: 50, unit: 'kg', activityDate: '2024-03-15', scope: 1, ghgpCategory: 'Fugitive Emissions', supplier: 'Frost Systems', facility: 'Bangalore Plant', description: 'R-134a recharge' },
    ],
    documentTexts: [
      { text: 'Service Report: CTS-2024-001\nProvider: CoolTech Services\nDate: 15/01/2024\nRefrigerant: R-410A\nQuantity Recharged: 25 kg\nSystem: Chiller Plant, Mumbai DC\nLeak Detected: Yes\nRepair: Valve replacement', expectedActivityType: 'REFRIGERANT_R410A', expectedQuantity: 25, expectedUnit: 'kg', description: 'R-410A leakage' },
      { text: 'Service Report: AC-2024-002\nProvider: Arctic Cooling\nDate: 15/02/2024\nRefrigerant: R-32\nQuantity Recharged: 10 kg\nSystem: VRF System, Delhi Office\nLeak Detected: Yes\nRepair: Coil replacement', expectedActivityType: 'REFRIGERANT_R32', expectedQuantity: 10, expectedUnit: 'kg', description: 'R-32 leakage' },
      { text: 'Service Report: FS-2024-003\nProvider: Frost Systems\nDate: 15/03/2024\nRefrigerant: R-134a\nQuantity Recharged: 50 kg\nSystem: Cold Storage, Bangalore Plant\nLeak Detected: Yes\nRepair: Compressor seal', expectedActivityType: 'REFRIGERANT_R134A', expectedQuantity: 50, expectedUnit: 'kg', description: 'R-134a leakage' },
    ],
  },
  {
    name: 'Purchased Steam',
    activityType: 'PURCHASED_STEAM',
    rawActivity: 'steam',
    manualInputs: [
      { quantity: 500, unit: 'tonnes', activityDate: '2024-01-20', scope: 2, ghgpCategory: 'Purchased Steam', supplier: 'Thermax Ltd', facility: 'Pune Factory', description: 'Process steam tonnes' },
      { quantity: 500000, unit: 'kg', activityDate: '2024-02-20', scope: 2, ghgpCategory: 'Purchased Steam', supplier: 'Forbes Marshall', facility: 'Chennai Plant', description: 'Process steam kg' },
      { quantity: 1000, unit: 'MWh', activityDate: '2024-03-20', scope: 2, ghgpCategory: 'Purchased Steam', supplier: 'Spirax Sarco', facility: 'Mumbai Facility', description: 'Steam energy MWh' },
    ],
    documentTexts: [
      { text: 'Steam Bill: THX-2024-001\nSupplier: Thermax Ltd\nDate: 20/01/2024\nProduct: Saturated Steam\nQuantity: 500 tonnes\nPressure: 10 bar\nTemperature: 184°C\nTotal Energy: 3,150 MWh\nFacility: Pune Factory', expectedActivityType: 'PURCHASED_STEAM', expectedQuantity: 500000, expectedUnit: 'kg', description: 'Steam tonnes converts to kg' },
      { text: 'Steam Bill: FM-2024-002\nSupplier: Forbes Marshall\nDate: 20/02/2024\nProduct: Superheated Steam\nQuantity: 500,000 kg\nPressure: 15 bar\nTemperature: 250°C\nFacility: Chennai Plant', expectedActivityType: 'PURCHASED_STEAM', expectedQuantity: 500000, expectedUnit: 'kg', description: 'Steam kg invoice' },
      { text: 'Steam Bill: SS-2024-003\nSupplier: Spirax Sarco\nDate: 20/03/2024\nProduct: Steam Supply\nQuantity: 1,000 MWh\nEquivalent: 1,587 tonnes\nFacility: Mumbai Facility', expectedActivityType: 'PURCHASED_STEAM', expectedQuantity: 1587000, expectedUnit: 'kg', description: 'Steam MWh converts to kg' },
    ],
  },
  {
    name: 'Purchased Goods (Spend-based)',
    activityType: 'PURCHASED_GOODS_SERVICES',
    rawActivity: 'purchased goods',
    manualInputs: [
      { quantity: 1000000, unit: 'INR', activityDate: '2024-01-31', scope: 3, ghgpCategory: 'Purchased Goods & Services', supplier: 'Office Supplies Co', facility: 'Mumbai HQ', description: 'Office supplies spend' },
      { quantity: 5000000, unit: 'INR', activityDate: '2024-02-29', scope: 3, ghgpCategory: 'Purchased Goods & Services', supplier: 'IT Hardware Ltd', facility: 'Bangalore DC', description: 'IT hardware spend' },
      { quantity: 2000000, unit: 'USD', activityDate: '2024-03-31', scope: 3, ghgpCategory: 'Purchased Goods & Services', supplier: 'Global Services Inc', facility: 'Delhi Office', description: 'Professional services USD' },
    ],
    documentTexts: [
      { text: 'Invoice No: OSC-2024-001\nSupplier: Office Supplies Co\nDate: 31/01/2024\nDescription: Office Stationery & Supplies\nAmount: 1,000,000 INR\nGST: 180,000 INR\nTotal: 1,180,000 INR\nCategory: Office Supplies', expectedActivityType: 'PURCHASED_GOODS_SERVICES', expectedQuantity: 1000000, expectedUnit: 'INR', description: 'Office supplies INR' },
      { text: 'Invoice No: ITH-2024-002\nSupplier: IT Hardware Ltd\nDate: 29/02/2024\nDescription: Laptops & Monitors (50 units)\nAmount: 5,000,000 INR\nGST: 900,000 INR\nTotal: 5,900,000 INR\nCategory: IT Equipment', expectedActivityType: 'PURCHASED_GOODS_SERVICES', expectedQuantity: 5000000, expectedUnit: 'INR', description: 'IT hardware INR' },
      { text: 'Invoice No: GSI-2024-003\nSupplier: Global Services Inc\nDate: 31/03/2024\nDescription: Consulting Services\nAmount: 2,000,000 USD\nCategory: Professional Services', expectedActivityType: 'PURCHASED_GOODS_SERVICES', expectedQuantity: 2000000, expectedUnit: 'USD', description: 'Professional services USD' },
    ],
  },
];

interface TestResult {
  testCase: string;
  subTest: string;
  manualPass: boolean;
  aiPass: boolean;
  activityMatch: boolean;
  quantityMatch: boolean;
  unitMatch: boolean;
  overallPass: boolean;
  manualActivityType?: string;
  manualQuantity?: number;
  manualUnit?: string;
  aiActivityType?: string;
  aiQuantity?: number;
  aiUnit?: string;
  errors: string[];
}

async function runSubTest(
  normalizationEngine: any,
  twoPassExtractor: any,
  testContext: any,
  manualInput: any,
  docText: any,
  testCaseName: string,
  subTestDesc: string,
  rawActivity: string
): Promise<TestResult> {
  const errors: string[] = [];
  
  // Manual Entry Normalization
  const manualNormResult = await normalizationEngine.normalize({
    date: manualInput.activityDate,
    activity: rawActivity,
    quantity: manualInput.quantity,
    unit: manualInput.unit,
    scope: manualInput.scope,
    category: manualInput.ghgpCategory,
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: manualInput.facility || '',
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
  
  const manualPass = manualNormResult.success;
  if (!manualPass) {
    errors.push(`Manual: ${manualNormResult.errors.map((e: any) => e.message).join(', ')}`);
  }
  
  // CSV/AI Extraction
  const classification = await classifyDocumentML(docText.text, 'text/plain', { hasText: true });
  const result = await twoPassExtractor.extract(docText.text, classification, testContext);
  const aiPass = result.finalActivities.length > 0;
  
  let activityMatch = false;
  let quantityMatch = false;
  let unitMatch = false;
  let manualActivityType = '';
  let manualQuantity = 0;
  let manualUnit = '';
  let aiActivityType = '';
  let aiQuantity = 0;
  let aiUnit = '';
  
  if (manualPass && manualNormResult.activity && aiPass) {
    const manualAct = manualNormResult.activity;
    const aiAct = result.finalActivities[0];
    
    manualActivityType = manualAct.activityType;
    manualQuantity = manualAct.normalizedQuantity.toNumber();
    manualUnit = manualAct.normalizedUnit;
    aiActivityType = aiAct.classification.activityType;
    aiQuantity = aiAct.reconstructedActivity.fields.quantity?.value || 0;
    aiUnit = aiAct.reconstructedActivity.fields.unit?.value || '';
    
    activityMatch = manualAct.activityType === aiAct.classification.activityType;
    quantityMatch = manualAct.normalizedQuantity.toString() === String(aiAct.reconstructedActivity.fields.quantity?.value);
    unitMatch = manualAct.normalizedUnit.toLowerCase() === String(aiAct.reconstructedActivity.fields.unit?.value).toLowerCase();
    
    if (!activityMatch) errors.push(`Activity type mismatch: Manual=${manualAct.activityType}, AI=${aiAct.classification.activityType}`);
    if (!quantityMatch) errors.push(`Quantity mismatch: Manual=${manualAct.normalizedQuantity}, AI=${aiAct.reconstructedActivity.fields.quantity?.value}`);
    if (!unitMatch) errors.push(`Unit mismatch: Manual=${manualAct.normalizedUnit}, AI=${aiAct.reconstructedActivity.fields.unit?.value}`);
  } else if (!aiPass) {
    errors.push('AI extraction returned no activities');
  }
  
  const overallPass = manualPass && aiPass && activityMatch && quantityMatch && unitMatch;
  
  return {
    testCase: testCaseName,
    subTest: subTestDesc,
    manualPass,
    aiPass,
    activityMatch,
    quantityMatch,
    unitMatch,
    overallPass,
    manualActivityType,
    manualQuantity,
    manualUnit,
    aiActivityType,
    aiQuantity,
    aiUnit,
    errors,
  };
}

async function main() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  COMPREHENSIVE CROSS-INGESTION EQUIVALENCE TEST SUITE');
  console.log('  Milestone 5.9.1 - Phase Report');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  await aiModelGateway.initialize();
  
  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const testContext = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    requestedBy: '00000000-0000-0000-0000-000000000002',
  };
  
  const allResults: TestResult[] = [];
  let totalTests = 0;
  let passedTests = 0;
  
  for (const testCase of COMPREHENSIVE_TEST_CASES) {
    console.log(`\n┌─────────────────────────────────────────────────────────────┐`);
    console.log(`│  ${testCase.name} (${testCase.activityType})`);
    console.log(`└─────────────────────────────────────────────────────────────┘`);
    
    // Test each manual input against each document text
    for (let i = 0; i < testCase.manualInputs.length; i++) {
      const manualInput = testCase.manualInputs[i];
      for (let j = 0; j < testCase.documentTexts.length; j++) {
        const docText = testCase.documentTexts[j];
        totalTests++;
        
        console.log(`\n  Test ${totalTests}: ${manualInput.description} ↔ ${docText.description}`);
        
        const result = await runSubTest(
          normalizationEngine,
          twoPassExtractor,
          testContext,
          manualInput,
          docText,
          testCase.name,
          `${manualInput.description} vs ${docText.description}`,
          testCase.rawActivity
        );
        
        allResults.push(result);
        
        if (result.overallPass) {
          passedTests++;
          console.log(`    ✓ PASS - Activity: ${result.activityMatch?'✓':'✗'} Qty: ${result.quantityMatch?'✓':'✗'} Unit: ${result.unitMatch?'✓':'✗'}`);
        } else {
          console.log(`    ✗ FAIL - ${result.errors.join('; ')}`);
        }
      }
    }
  }
  
  // Summary by Activity Type
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  SUMMARY BY ACTIVITY TYPE');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  const byActivity: Record<string, { total: number; passed: number; failed: number }> = {};
  
  for (const result of allResults) {
    if (!byActivity[result.testCase]) {
      byActivity[result.testCase] = { total: 0, passed: 0, failed: 0 };
    }
    byActivity[result.testCase].total++;
    if (result.overallPass) {
      byActivity[result.testCase].passed++;
    } else {
      byActivity[result.testCase].failed++;
    }
  }
  
  for (const [activity, stats] of Object.entries(byActivity)) {
    const rate = ((stats.passed / stats.total) * 100).toFixed(1);
    const status = stats.failed === 0 ? '✓' : '✗';
    console.log(`  ${status} ${activity}: ${stats.passed}/${stats.total} passed (${rate}%)`);
  }
  
  // Overall Summary
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  OVERALL SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  const overallRate = ((passedTests / totalTests) * 100).toFixed(1);
  console.log(`  Total Sub-Tests: ${totalTests}`);
  console.log(`  Passed: ${passedTests}`);
  console.log(`  Failed: ${totalTests - passedTests}`);
  console.log(`  Success Rate: ${overallRate}%`);
  
  if (passedTests === totalTests) {
    console.log('\n  ✓ ALL TESTS PASSED - COMPREHENSIVE EQUIVALENCE PROVEN');
  } else {
    console.log('\n  ✗ SOME TESTS FAILED - Review failures above');
    console.log('\n  Failed Tests:');
    for (const result of allResults.filter(r => !r.overallPass)) {
      console.log(`    - ${result.testCase}: ${result.subTest}`);
      for (const err of result.errors) {
        console.log(`      → ${err}`);
      }
    }
  }
  
  // Test Coverage Matrix
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  TEST COVERAGE MATRIX');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  console.log('  Activity Type              | Manual Cases | Doc Cases | Total Tests | Pass Rate');
  console.log('  ───────────────────────────┼──────────────┼───────────┼─────────────┼──────────');
  for (const [activity, stats] of Object.entries(byActivity)) {
    const testCase = COMPREHENSIVE_TEST_CASES.find(t => t.name === activity);
    const manualCases = testCase?.manualInputs.length || 0;
    const docCases = testCase?.documentTexts.length || 0;
    const rate = ((stats.passed / stats.total) * 100).toFixed(1);
    console.log(`  ${activity.padEnd(27)} | ${String(manualCases).padStart(12)} | ${String(docCases).padStart(9)} | ${String(stats.total).padStart(11)} | ${rate.padStart(7)}%`);
  }
  
  // Unit Conversion Tests
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  UNIT CONVERSION VALIDATION');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  const unitTests = allResults.filter(r => 
    r.manualUnit !== r.aiUnit && r.manualQuantity !== r.aiQuantity && r.overallPass
  );
  
  if (unitTests.length > 0) {
    console.log('  Tests with unit conversions that passed:');
    for (const t of unitTests) {
      console.log(`    • ${t.testCase}: ${t.manualQuantity} ${t.manualUnit} → ${t.aiQuantity} ${t.aiUnit} ✓`);
    }
  } else {
    console.log('  No cross-unit conversion tests in this run (same units used)');
  }
  
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  TEST COMPLETE');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  process.exit(passedTests === totalTests ? 0 : 1);
}

main().catch(console.error);