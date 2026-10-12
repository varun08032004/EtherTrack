import { Pool } from 'pg';
import 'dotenv/config';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

export interface ConsolidationBoundary {
  organizationId: string;
  approach: 'equity_share' | 'financial_control' | 'operational_control';
  includedFacilityIds: string[];
  includedBusinessUnitIds: string[];
  includedOrgIds: string[];
}

/**
 * Resolves the consolidation boundary for an organization based on its
 * configured consolidation approach (GHGP Corporate Standard Chapter 3).
 * 
 * - operational_control: Include facilities where organization has operational control
 * - financial_control: Include facilities where organization has financial control  
 * - equity_share: Include facilities proportional to equity share
 */
export async function resolveConsolidationBoundary(
  organizationId: string,
  reportingPeriodId?: string
): Promise<ConsolidationBoundary> {
  const client = await pool.connect();
  try {
    // Get organization's consolidation approach
    const orgResult = await client.query(`
      SELECT 
        o.org_id,
        o.consolidation_approach_id,
        ca.code as approach_code
      FROM organizations o
      JOIN consolidation_approaches ca ON ca.approach_id = o.consolidation_approach_id
      WHERE o.org_id = $1
    `, [organizationId]);

    if (orgResult.rows.length === 0) {
      throw new Error(`Organization ${organizationId} not found`);
    }

    const org = orgResult.rows[0];
    const approach = org.approach_code as 'equity_share' | 'financial_control' | 'operational_control';

    let includedFacilityIds: string[] = [];
    let includedBusinessUnitIds: string[] = [];
    let includedOrgIds: string[] = [organizationId];

    // Get all descendant organizations (closure table)
    const descendantOrgs = await client.query(`
      SELECT oh.org_id 
      FROM organization_hierarchy oh
      WHERE oh.ancestor_org_id = $1
    `, [organizationId]);

    const allOrgIds = descendantOrgs.rows.map(r => r.org_id);

    if (approach === 'operational_control') {
      // Include facilities where control_type = 'operational' OR ownership_type = 'owned'
      const facilities = await client.query(`
        SELECT f.facility_id, f.bu_id
        FROM facilities f
        JOIN business_units bu ON bu.bu_id = f.bu_id
        WHERE f.org_id = ANY($1)
          AND f.is_active = TRUE
          AND (f.control_type = 'operational' OR f.ownership_type = 'owned')
      `, [allOrgIds]);

      includedFacilityIds = facilities.rows.map(r => r.facility_id);
      includedBusinessUnitIds = [...new Set(facilities.rows.map(r => r.bu_id))];

    } else if (approach === 'financial_control') {
      // Include facilities where control_type = 'financial' OR ownership_type IN ('owned', 'leased')
      const facilities = await client.query(`
        SELECT f.facility_id, f.bu_id
        FROM facilities f
        JOIN business_units bu ON bu.bu_id = f.bu_id
        WHERE f.org_id = ANY($1)
          AND f.is_active = TRUE
          AND (f.control_type = 'financial' OR f.ownership_type IN ('owned', 'leased'))
      `, [allOrgIds]);

      includedFacilityIds = facilities.rows.map(r => r.facility_id);
      includedBusinessUnitIds = [...new Set(facilities.rows.map(r => r.bu_id))];

    } else if (approach === 'equity_share') {
      // Include all facilities in descendant orgs, weighted by equity_share_pct
      // For calculation purposes, include all but track equity share for proportional allocation
      const facilities = await client.query(`
        SELECT f.facility_id, f.bu_id, f.equity_share_pct
        FROM facilities f
        JOIN business_units bu ON bu.bu_id = f.bu_id
        WHERE f.org_id = ANY($1)
          AND f.is_active = TRUE
      `, [allOrgIds]);

      includedFacilityIds = facilities.rows.map(r => r.facility_id);
      includedBusinessUnitIds = [...new Set(facilities.rows.map(r => r.bu_id))];
    }

    return {
      organizationId,
      approach,
      includedFacilityIds,
      includedBusinessUnitIds,
      includedOrgIds: allOrgIds
    };
  } finally {
    client.release();
  }
}

/**
 * Check if a facility is within the consolidation boundary
 */
export async function isFacilityInBoundary(
  facilityId: string,
  boundary: ConsolidationBoundary
): Promise<boolean> {
  return boundary.includedFacilityIds.includes(facilityId);
}

/**
 * Check if a business unit is within the consolidation boundary
 */
export async function isBusinessUnitInBoundary(
  buId: string,
  boundary: ConsolidationBoundary
): Promise<boolean> {
  return boundary.includedBusinessUnitIds.includes(buId);
}

/**
 * Filter calculations to only include those within the consolidation boundary
 */
export function filterCalculationsByBoundary<T extends { facilityId?: string; businessUnitId?: string; orgId?: string }>(
  calculations: T[],
  boundary: ConsolidationBoundary
): T[] {
  return calculations.filter(calc => {
    // If no facility/BU/org specified, include (org-level)
    if (!calc.facilityId && !calc.businessUnitId && !calc.orgId) {
      return true;
    }
    // Check facility
    if (calc.facilityId && !boundary.includedFacilityIds.includes(calc.facilityId)) {
      return false;
    }
    // Check business unit
    if (calc.businessUnitId && !boundary.includedBusinessUnitIds.includes(calc.businessUnitId)) {
      return false;
    }
    // Check org
    if (calc.orgId && !boundary.includedOrgIds.includes(calc.orgId)) {
      return false;
    }
    return true;
  });
}

export default {
  resolveConsolidationBoundary,
  isFacilityInBoundary,
  isBusinessUnitInBoundary,
  filterCalculationsByBoundary
};