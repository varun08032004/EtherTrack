import { Decimal } from 'decimal.js';
import { ActivityNormalizationEngine, NormalizedActivity } from '../activityNormalizationService';
import { GHGLedgerService } from '../ghgLedgerService';
import { safeQuery } from '../../db/pool';

export interface FacilityReconciliationResult {
  facilityId: string;
  periodStart: string;
  periodEnd: string;
  reconciliationItems: ReconciliationItem[];
  overallStatus: 'PASS' | 'WARNING' | 'FAIL';
  summary: string;
}

export interface ReconciliationItem {
  type: 'ELECTRICITY_VS_DG' | 'METER_VS_BILL' | 'DG_FUEL_VS_RUNTIME' | 'SCOPE_MISMATCH';
  severity: 'INFO' | 'WARNING' | 'ERROR';
  title: string;
  description: string;
  gridElectricity?: { quantity: Decimal; unit: string; source: string };
  dgDiesel?: { quantity: Decimal; unit: string; source: string };
  meterReading?: { quantity: Decimal; unit: string; source: string };
  billQuantity?: { quantity: Decimal; unit: string; source: string };
  variancePct?: number;
  suggestedResolution: string;
}

const RECONCILIATION_TOLERANCE_PCT = 10; // 10% tolerance for meter vs bill
const DG_ELECTRICITY_EQUIVALENCE_RATIO = 3.5; // 1L diesel ≈ 3.5 kWh (approximate)

/**
 * Reconcile electricity and diesel generator records for a facility
 * Checks for potential double-counting and data consistency
 */
export async function reconcileFacilityElectricityAndDG(
  facilityId: string,
  periodStart: string,
  periodEnd: string,
  organizationId: string
): Promise<FacilityReconciliationResult> {
  const items: ReconciliationItem[] = [];

  // 1. Get all normalized activities for this facility in the period
  const activities = await getNormalizedActivitiesForFacility(facilityId, periodStart, periodEnd, organizationId);

  // Separate grid electricity and diesel activities
  const gridActivities = activities.filter(a => 
    a.activityType === 'GRID_ELECTRICITY' || a.activityType === 'CAPTIVE_ELECTRICITY' || a.activityType === 'PURCHASED_ELECTRICITY'
  );
  
  const dgActivities = activities.filter(a => 
    a.activityType === 'DIESEL_COMBUSTION' && isDGActivity(a)
  );

  // 2. Check electricity vs DG reconciliation
  if (gridActivities.length > 0 && dgActivities.length > 0) {
    const totalGrid = gridActivities.reduce((sum, a) => sum.plus(a.normalizedQuantity), new Decimal(0));
    const totalDG = dgActivities.reduce((sum, a) => sum.plus(a.normalizedQuantity), new Decimal(0));

    // Convert diesel to electricity equivalent for comparison
    // 1 L diesel ≈ 3.5 kWh (rough approximation)
    const dgElectricityEquivalent = totalDG.mul(DG_ELECTRICITY_EQUIVALENCE_RATIO);
    const variancePct = totalGrid.isZero() ? 100 : dgElectricityEquivalent.div(totalGrid).mul(100).toNumber();

    if (variancePct > 50) {
      items.push({
        type: 'ELECTRICITY_VS_DG',
        severity: 'WARNING',
        title: 'High DG diesel vs grid electricity ratio',
        description: `DG diesel consumption (${totalDG.toFixed(2)} L ≈ ${dgElectricityEquivalent.toFixed(2)} kWh equivalent) is ${variancePct.toFixed(1)}% of grid electricity (${totalGrid.toFixed(2)} kWh). This may indicate DG is primary power source, not just backup.`,
        gridElectricity: { quantity: totalGrid, unit: 'kWh', source: 'aggregated' },
        dgDiesel: { quantity: totalDG, unit: 'L', source: 'aggregated' },
        variancePct,
        suggestedResolution: 'Verify if DG is primary power source. If facility relies primarily on DG, grid electricity should be minimal. If DG is backup, diesel consumption should be much lower than grid electricity equivalent.'
      });
    } else if (variancePct < 5 && variancePct > 0) {
      items.push({
        type: 'ELECTRICITY_VS_DG',
        severity: 'INFO',
        title: 'DG diesel consumption is low relative to grid electricity',
        description: `DG diesel (${totalDG.toFixed(2)} L ≈ ${dgElectricityEquivalent.toFixed(2)} kWh) is ${variancePct.toFixed(1)}% of grid electricity. Consistent with backup generator usage.`,
        gridElectricity: { quantity: totalGrid, unit: 'kWh', source: 'aggregated' },
        dgDiesel: { quantity: totalDG, unit: 'L', source: 'aggregated' },
        variancePct,
        suggestedResolution: 'No action needed. Low DG usage consistent with backup generator operation during grid outages.'
      });
    }
  }

  // 3. Check meter reading vs bill reconciliation for grid electricity
  for (const grid of gridActivities) {
    if (grid.metadata?.meterReading && grid.metadata?.billQuantity) {
      const meter = new Decimal(grid.metadata.meterReading);
      const bill = new Decimal(grid.metadata.billQuantity);
      const variancePct = bill.isZero() ? 0 : meter.minus(bill).abs().div(bill).mul(100).toNumber();

      if (variancePct > RECONCILIATION_TOLERANCE_PCT) {
        items.push({
          type: 'METER_VS_BILL',
          severity: 'WARNING',
          title: 'Meter reading vs bill variance exceeds tolerance',
          description: `Meter reading (${meter.toFixed(2)} ${grid.normalizedUnit}) differs from bill quantity (${bill.toFixed(2)} ${grid.normalizedUnit}) by ${variancePct.toFixed(1)}%.`,
          meterReading: { quantity: meter, unit: grid.normalizedUnit, source: grid.metadata.meterReadingSource || 'meter' },
          billQuantity: { quantity: bill, unit: grid.normalizedUnit, source: 'bill' },
          variancePct,
          suggestedResolution: 'Check for meter reading errors, billing period misalignment, or unmetered consumption. Verify meter multiplier and billing period dates.'
        });
      }
    }
  }

  // 4. Check DG fuel vs runtime if available
  for (const dg of dgActivities) {
    if (dg.metadata?.runtimeHours && dg.metadata?.generatorCapacityKw) {
      const runtimeHours = new Decimal(dg.metadata.runtimeHours);
      const capacityKw = new Decimal(dg.metadata.generatorCapacityKw);
      const expectedKwh = runtimeHours.mul(capacityKw);
      const dieselKwhEquivalent = dg.normalizedQuantity.mul(DG_ELECTRICITY_EQUIVALENCE_RATIO);
      const variancePct = expectedKwh.isZero() ? 0 : dieselKwhEquivalent.minus(expectedKwh).abs().div(expectedKwh).mul(100).toNumber();

      if (variancePct > 30) {
        items.push({
          type: 'DG_FUEL_VS_RUNTIME',
          severity: 'WARNING',
          title: 'DG fuel consumption vs runtime/capacity mismatch',
          description: `Diesel fuel (${dg.normalizedQuantity.toFixed(2)} L ≈ ${dieselKwhEquivalent.toFixed(2)} kWh) differs from expected generation (${expectedKwh.toFixed(2)} kWh from ${runtimeHours.toFixed(1)} hrs × ${capacityKw.toFixed(0)} kW) by ${variancePct.toFixed(1)}%.`,
          dgDiesel: { quantity: dg.normalizedQuantity, unit: 'L', source: 'fuel record' },
          variancePct,
          suggestedResolution: 'Check generator capacity rating, load factor, fuel meter accuracy, or if multiple generators share fuel supply.'
        });
      }
    }
  }

  // 5. Check for scope mismatches (electricity in scope 1, diesel in scope 2)
  const scopeMismatches = activities.filter(a => 
    (a.activityType === 'GRID_ELECTRICITY' && a.scope === 1) ||
    (a.activityType === 'DIESEL_COMBUSTION' && a.scope === 2)
  );

  for (const mismatch of scopeMismatches) {
    items.push({
      type: 'SCOPE_MISMATCH',
      severity: 'ERROR',
      title: `Scope mismatch: ${mismatch.activityType} reported in Scope ${mismatch.scope}`,
      description: `${mismatch.activityType} should be reported in ${mismatch.activityType === 'GRID_ELECTRICITY' ? 'Scope 2' : 'Scope 1'}. Current scope assignment may be incorrect.`,
      suggestedResolution: `Grid electricity must be Scope 2 (purchased electricity). Diesel combustion must be Scope 1 (stationary combustion). Correct the scope assignment.`
    });
  }

  // Determine overall status
  let overallStatus: FacilityReconciliationResult['overallStatus'] = 'PASS';
  if (items.some(i => i.severity === 'ERROR')) overallStatus = 'FAIL';
  else if (items.some(i => i.severity === 'WARNING')) overallStatus = 'WARNING';

  return {
    facilityId,
    periodStart,
    periodEnd,
    reconciliationItems: items,
    overallStatus,
    summary: `${items.length} reconciliation checks: ${items.filter(i => i.severity === 'ERROR').length} errors, ${items.filter(i => i.severity === 'WARNING').length} warnings, ${items.filter(i => i.severity === 'INFO').length} info`
  };
}

/**
 * Get all normalized activities for a facility in a period
 */
async function getNormalizedActivitiesForFacility(
  facilityId: string,
  periodStart: string,
  periodEnd: string,
  organizationId: string
): Promise<NormalizedActivity[]> {
  const { rows } = await safeQuery(
    `SELECT gl.*, 
        gl.normalized_quantity as "normalizedQuantity",
        gl.normalized_unit as "normalizedUnit",
        gl.canonical_activity_type as "activityType",
        gl.activity_date as "activityDate",
        gl.ghg_scope as "scope",
        gl.emission_category as "emissionCategory",
        gl.geography,
        gl.metadata
     FROM ghg_ledger gl
     WHERE gl.facility_id = $1
       AND gl.organization_id = $2
       AND gl.activity_date >= $3
       AND gl.activity_date <= $4
       AND gl.state = 'POSTED'
     ORDER BY gl.activity_date`,
    [facilityId, organizationId, periodStart, periodEnd]
  );

  return rows.map(r => ({
    activityType: r.activityType,
    normalizedQuantity: new Decimal(r.normalizedQuantity),
    normalizedUnit: r.normalizedUnit,
    activityDate: r.activityDate,
    scope: r.scope,
    ghgpCategory: r.emissionCategory,
    geography: r.geography,
    metadata: r.metadata
  }));
}

/**
 * Check if diesel activity is likely a DG/Generator
 */
function isDGActivity(activity: NormalizedActivity): boolean {
  const contextHints = activity.metadata?.contextHints as string[] || [];
  const keywords = ['generator', 'dg', 'dg set', 'backup', 'standby', 'emergency', 'genset'];
  return keywords.some(k => contextHints.some(h => h.toLowerCase().includes(k)));
}

export { RECONCILIATION_TOLERANCE_PCT, DG_ELECTRICITY_EQUIVALENCE_RATIO };