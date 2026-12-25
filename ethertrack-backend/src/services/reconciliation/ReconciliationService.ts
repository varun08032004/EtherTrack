// Reconciliation Service - Unified reconciliation across all inventory tables
// READ-ONLY by default; repair operations require explicit authorization

import { safeQuery as query, withTransaction } from '../../../db/pool.js';
import { creditLedger } from '../../../services/creditLedger.js';

export interface ReconciliationIssue {
  entityType: 'position' | 'ledger_balance' | 'carbon_account' | 'listing' | 'transfer' | 'trade';
  entityId: string;
  expected: number;
  actual: number;
  difference: number;
  severity: 'P1' | 'P2' | 'P3';
  relatedTradeId?: string;
  relatedListingId?: string;
  suggestedRemediation: string;
  metadata?: Record<string, any>;
}

export interface ReconciliationReport {
  timestamp: Date;
  totalEntitiesChecked: number;
  issuesFound: number;
  issues: ReconciliationIssue[];
  summary: {
    p1: number;
    p2: number;
    p3: number;
  };
}

export class ReconciliationService {
  private static readonly SEVERITY_THRESHOLDS = {
    p1: 0,      // Any difference is P1 for financial data
    p2: 0.001,  // Small rounding differences
    p3: 0.01    // Minor discrepancies
  };

  /**
   * Run full reconciliation across all inventory tables
   */
  async runFullReconciliation(): Promise<ReconciliationReport> {
    const issues: ReconciliationIssue[] = [];
    let totalChecked = 0;

    // 1. Credit ledger balances vs on-chain
    const ledgerIssues = await this.reconcileCreditLedgerBalances();
    issues.push(...ledgerIssues.issues);
    totalChecked += ledgerIssues.checked;

    // 2. Ownership positions invariants
    const positionIssues = await this.reconcileOwnershipPositions();
    issues.push(...positionIssues.issues);
    totalChecked += positionIssues.checked;

    // 3. Listings vs reservations
    const listingIssues = await this.reconcileListingsVsReservations();
    issues.push(...listingIssues.issues);
    totalChecked += listingIssues.checked;

    // 4. Credit transfers vs trades
    const transferIssues = await this.reconcileTransfersVsTrades();
    issues.push(...transferIssues.issues);
    totalChecked += transferIssues.checked;

    // 5. Carbon double-entry ledger
    const carbonIssues = await this.reconcileCarbonLedger();
    issues.push(...carbonIssues.issues);
    totalChecked += carbonIssues.checked;

    // 6. Trade settlement vs credit transfers
    const tradeIssues = await this.reconcileTradesVsTransfers();
    issues.push(...tradeIssues.issues);
    totalChecked += tradeIssues.checked;

    // 7. Credit ledger vs on-chain (sample check)
    const ledgerChainIssues = await this.reconcileLedgerVsChain();
    issues.push(...ledgerChainIssues.issues);
    totalChecked += ledgerChainIssues.checked;

    const p1 = issues.filter(i => i.severity === 'P1').length;
    const p2 = issues.filter(i => i.severity === 'P2').length;
    const p3 = issues.filter(i => i.severity === 'P3').length;

    return {
      timestamp: new Date(),
      totalEntitiesChecked: totalChecked,
      issuesFound: issues.length,
      issues,
      summary: { p1, p2, p3 }
    };
  }

  /**
   * Reconcile credit_ledger_balances table invariants
   */
  async reconcileCreditLedgerBalances(): Promise<{ issues: any[]; checked: number }> {
    const issues: any[] = [];
    let checked = 0;

    const { rows } = await query(`
      SELECT user_id, token_id, balance, reserved_balance, total_retired
      FROM credit_ledger_balances
      WHERE balance > 0 OR reserved_balance > 0 OR total_retired > 0
    `);

    for (const row of rows) {
      checked++;

      // Check: balance >= reserved_balance (enforced by DB constraint, but verify)
      if (Number(row.balance) < Number(row.reserved_balance || 0)) {
        issues.push(this.createIssue({
          entityType: 'ledger_balance',
          entityId: `${row.user_id}:${row.token_id}`,
          expected: row.balance,
          actual: row.reserved_balance,
          difference: Number(row.reserved_balance) - Number(row.balance),
          severity: 'P1',
          suggestedRemediation: 'Release excess reservations or investigate double-booking',
          metadata: { balance: row.balance, reserved_balance: row.reserved_balance }
        }));
      }

      // Check: balance >= 0
      if (Number(row.balance) < 0) {
        issues.push(this.createIssue({
          entityType: 'ledger_balance',
          entityId: `${row.user_id}:${row.token_id}`,
          expected: 0,
          actual: row.balance,
          difference: -Number(row.balance),
          severity: 'P1',
          suggestedRemediation: 'Investigate negative balance - possible double-spend or missing credit'
        }));
      }

      // Check: reserved_balance >= 0
      if (Number(row.reserved_balance || 0) < 0) {
        issues.push(this.createIssue({
          entityType: 'ledger_balance',
          entityId: `${row.user_id}:${row.token_id}`,
          expected: 0,
          actual: row.reserved_balance,
          difference: -Number(row.reserved_balance || 0),
          severity: 'P1',
          suggestedRemediation: 'Investigate negative reserved balance'
        }));
      }
    }

    return { issues, checked };
  }

  /**
   * Reconcile ownership_positions invariants
   */
  async reconcileOwnershipPositions(): Promise<{ issues: any[]; checked: number }> {
    const issues: any[] = [];
    let checked = 0;

    const { rows } = await query(`
      SELECT position_id, owner_id, asset_id, custody_type, owned_quantity, reserved_quantity, status
      FROM ownership_positions
      WHERE owned_quantity > 0 OR reserved_quantity > 0
    `);

    for (const row of rows) {
      checked++;

      const owned = Number(row.owned_quantity);
      const reserved = Number(row.reserved_quantity);
      const available = owned - reserved;

      // Check: owned >= reserved
      if (owned < reserved) {
        issues.push(this.createIssue({
          entityType: 'position',
          entityId: row.position_id,
          expected: row.owned_quantity,
          actual: row.reserved_quantity,
          difference: reserved - owned,
          severity: 'P1',
          relatedTradeId: undefined,
          suggestedRemediation: 'Release excess reservations or investigate oversell',
          metadata: { owned, reserved, available }
        }));
      }

      // Check: available >= 0
      if (available < 0) {
        issues.push(this.createIssue({
          entityType: 'position',
          entityId: row.position_id,
          expected: 0,
          actual: available,
          difference: -available,
          severity: 'P1',
          suggestedRemediation: 'Investigate negative available - possible double-sell'
        }));
      }

      // Check: owned >= 0
      if (owned < 0) {
        issues.push(this.createIssue({
          entityType: 'position',
          entityId: row.position_id,
          expected: 0,
          actual: owned,
          difference: -owned,
          severity: 'P1',
          suggestedRemediation: 'Investigate negative owned quantity'
        }));
      }
    }

    return { issues, checked };
  }

  /**
   * Reconcile listings vs reservations
   */
  async reconcileListingsVsReservations(): Promise<{ issues: any[]; checked: number }> {
    const issues: any[] = [];
    let checked = 0;

    // Check ledger_listings vs credit_ledger_balances reservations
    const ledgerListings = await query(`
      SELECT ll.id, ll.seller_id, ll.token_id, ll.amount_remaining, ll.active,
             COALESCE(clb.reserved_balance, 0) as reserved_balance
      FROM ledger_listings ll
      LEFT JOIN credit_ledger_balances clb 
        ON clb.user_id = ll.seller_id AND clb.token_id = ll.token_id
      WHERE ll.active = TRUE
    `);

    for (const row of ledgerListings.rows) {
      checked++;

      const listingAmount = Number(row.amount_remaining);
      const reserved = Number(row.reserved_balance || 0);

      if (listingAmount > reserved) {
        issues.push(this.createIssue({
          entityType: 'listing',
          entityId: row.id,
          expected: listingAmount,
          actual: reserved,
          difference: listingAmount - reserved,
          severity: 'P2',
          relatedListingId: row.id,
          suggestedRemediation: 'Listing amount exceeds reserved balance - possible reservation leak or manual DB edit',
          metadata: { sellerId: row.seller_id, tokenId: row.token_id }
        }));
      }

      // Check if listing is active but seller has no position
      if (reserved === 0 && listingAmount > 0) {
        issues.push(this.createIssue({
          entityType: 'listing',
          entityId: row.id,
          expected: listingAmount,
          actual: 0,
          difference: listingAmount,
          severity: 'P1',
          relatedListingId: row.id,
          suggestedRemediation: 'Active listing with zero reservation - possible orphaned listing'
        }));
      }
    }

    // Check onchain listings vs ownership_positions
    const onchainListings = await query(`
      SELECT l.listing_id, l.seller_id, l.asset_id, l.remaining_quantity, l.status,
             op.reserved_quantity
      FROM listings l
      LEFT JOIN ownership_positions op 
        ON op.owner_id = l.seller_id AND op.asset_id = l.asset_id AND op.custody_type = 'onchain' AND op.status = 'active'
      WHERE l.status = 'active'
    `);

    for (const row of onchainListings.rows) {
      checked++;

      const listingAmount = Number(row.remaining_quantity);
      const reserved = Number(row.reserved_quantity || 0);

      if (listingAmount > reserved) {
        issues.push(this.createIssue({
          entityType: 'listing',
          entityId: row.listing_id,
          expected: listingAmount,
          actual: reserved,
          difference: listingAmount - reserved,
          severity: 'P2',
          relatedListingId: row.listing_id,
          suggestedRemediation: 'Onchain listing exceeds reserved position - possible double-listing'
        }));
      }
    }

    return { issues, checked };
  }

  /**
   * Reconcile credit_transfers vs trades
   */
  async reconcileTransfersVsTrades(): Promise<{ issues: any[]; checked: number }> {
    const issues: any[] = [];
    let checked = 0;

    const { rows } = await query(`
      SELECT ct.transfer_id, ct.trade_id, ct.quantity, ct.status,
             t.settlement_state, t.status as trade_status
      FROM credit_transfers ct
      JOIN trades t ON t.id = ct.trade_id
    `);

    for (const row of rows.rows) {
      checked++;

      // Check: transfer status vs trade settlement state
      if (row.status === 'CONFIRMED' && row.settlement_state !== 'SETTLED') {
        issues.push(this.createIssue({
          entityType: 'transfer',
          entityId: row.transfer_id,
          expected: 'SETTLED',
          actual: row.settlement_state,
          difference: -1,
          severity: 'P2',
          relatedTradeId: row.trade_id,
          suggestedRemediation: 'Transfer confirmed but trade not settled - investigate incomplete settlement'
        }));
      }

      // Check: failed transfer with settled trade
      if (row.status === 'FAILED' && row.trade_status === 'completed') {
        issues.push(this.createIssue({
          entityType: 'transfer',
          entityId: row.transfer_id,
          expected: 'CONFIRMED',
          actual: 'FAILED',
          difference: -1,
          severity: 'P1',
          relatedTradeId: row.trade_id,
          suggestedRemediation: 'Transfer failed but trade completed - credit transfer may be missing'
        }));
      }
    }

    return { issues, checked };
  }

  /**
   * Reconcile carbon double-entry ledger
   */
  async reconcileCarbonLedger(): Promise<{ issues: any[]; checked: number }> {
    const issues: any[] = [];
    let checked = 0;

    // Check carbon_account_balances vs carbon_journal_lines
    const { rows: accounts } = await query(`
      SELECT cab.account_id, cab.balance, ca.account_type, ca.owner_id
      FROM carbon_account_balances cab
      JOIN carbon_accounts ca ON ca.account_id = cab.account_id
    `);

    for (const account of accounts) {
      checked++;

      // Compute balance from journal lines
      const { rows: journalBalance } = await query(`
        SELECT COALESCE(SUM(credit_quantity), 0) - COALESCE(SUM(debit_quantity), 0) as computed_balance
        FROM carbon_journal_lines
        WHERE account_id = $1
      `, [account.account_id]);

      const computedBalance = Number(journalBalance[0]?.computed_balance || 0);
      const storedBalance = Number(account.balance);

      if (computedBalance !== storedBalance) {
        issues.push(this.createIssue({
          entityType: 'carbon_account',
          entityId: account.account_id,
          expected: storedBalance,
          actual: computedBalance,
          difference: computedBalance - storedBalance,
          severity: 'P1',
          suggestedRemediation: 'Carbon account balance drift - recompute from journal lines',
          metadata: { accountType: account.account_type, ownerId: account.owner_id }
        }));
      }
    }

    return { issues, checked };
  }

  /**
   * Reconcile trades vs credit transfers
   */
  async reconcileTradesVsTransfers(): Promise<{ issues: any[]; checked: number }> {
    const issues: any[] = [];
    let checked = 0;

    // Check: completed trades without credit transfer
    const { rows: trades } = await query(`
      SELECT t.id as trade_id, t.quantity, t.status, t.settlement_state
      FROM trades t
      LEFT JOIN credit_transfers ct ON ct.trade_id = t.id
      WHERE t.status = 'completed' AND t.settlement_state = 'SETTLED'
    `);

    for (const trade of trades) {
      checked++;
      issues.push(this.createIssue({
        entityType: 'trade',
        entityId: trade.trade_id,
        expected: 1,
        actual: 0,
        difference: -1,
        severity: 'P1',
        relatedTradeId: trade.trade_id,
        suggestedRemediation: 'Completed trade missing credit transfer - execute transfer or mark as reconciled',
        metadata: { quantity: trade.quantity, status: trade.status }
      }));
    }

    // Check: credit transfers without matching trade
    const { rows: orphanTransfers } = await query(`
      SELECT ct.transfer_id, ct.trade_id, ct.quantity, ct.status
      FROM credit_transfers ct
      LEFT JOIN trades t ON t.id = ct.trade_id
      WHERE t.id IS NULL
    `);

    for (const transfer of orphanTransfers) {
      checked++;
      issues.push(this.createIssue({
        entityType: 'transfer',
        entityId: transfer.transfer_id,
        expected: 'valid trade',
        actual: 'no trade',
        difference: -1,
        severity: 'P2',
        suggestedRemediation: 'Orphaned credit transfer - investigate trade deletion or linking issue',
        metadata: { tradeId: transfer.trade_id, quantity: transfer.quantity }
      }));
    }

    return { issues, checked };
  }

  /**
   * Sample reconciliation of ledger balances vs on-chain
   */
  async reconcileLedgerVsChain(): Promise<{ issues: any[]; checked: number }> {
    const issues: any[] = [];
    let checked = 0;

    // Only check a sample to avoid rate limits
    const { rows: balances } = await query(`
      SELECT clb.user_id, clb.token_id, clb.balance, clb.reserved_balance
      FROM credit_ledger_balances clb
      WHERE clb.balance > 0 OR clb.reserved_balance > 0
      ORDER BY random()
      LIMIT 50
    `);

    for (const balance of balances) {
      checked++;
      try {
        const result = await creditLedger.verifyLedgerBalance(balance.user_id, balance.token_id);
        if (!result.matches) {
          issues.push(this.createIssue({
            entityType: 'ledger_balance',
            entityId: `${balance.user_id}:${balance.token_id}`,
            expected: result.db,
            actual: result.onChain,
            difference: result.onChain - result.db,
            severity: 'P1',
            suggestedRemediation: 'Ledger balance mismatch with on-chain - run syncLedgerBalanceToChain or investigate',
            metadata: { dbBalance: balance.balance, dbReserved: balance.reserved_balance, onChainBalance: result.onChain }
          }));
        }
      } catch (error) {
        issues.push(this.createIssue({
          entityType: 'ledger_balance',
          entityId: `${balance.user_id}:${balance.token_id}`,
          expected: balance.balance,
          actual: 'error',
          difference: 0,
          severity: 'P2',
          suggestedRemediation: `On-chain verification failed: ${error instanceof Error ? error.message : 'unknown'}`,
          metadata: { error: error instanceof Error ? error.message : String(error) }
        }));
      }
    }

    return { issues, checked };
  }

  /**
   * Create a standardized reconciliation issue
   */
  private createIssue(input: {
    entityType: any;
    entityId: string;
    expected: any;
    actual: any;
    difference: number;
    severity: 'P1' | 'P2' | 'P3';
    relatedTradeId?: string;
    relatedListingId?: string;
    suggestedRemediation: string;
    metadata?: Record<string, any>;
  }): ReconciliationIssue {
    const absDiff = Math.abs(input.difference);
    let severity = input.severity;
    
    // Auto-adjust severity based on difference magnitude
    if (absDiff > 1000) severity = 'P1';
    else if (absDiff > 100) severity = 'P2';
    else if (absDiff > 1) severity = 'P3';

    return {
      entityType: input.entityType,
      entityId: input.entityId,
      expected: input.expected,
      actual: input.actual,
      difference: input.difference,
      severity,
      relatedTradeId: input.relatedTradeId,
      relatedListingId: input.relatedListingId,
      suggestedRemediation: input.suggestedRemediation,
      metadata: input.metadata
    };
  }

  /**
   * Generate repair commands for issues (READ-ONLY - does not execute)
   */
  generateRepairCommands(issues: ReconciliationIssue[]): string[] {
    const commands: string[] = [];

    for (const issue of issues) {
      switch (issue.entityType) {
        case 'ledger_balance':
          if (issue.difference > 0) {
            commands.push(
              `-- OVERSTATED: Balance higher than actual by ${issue.difference}\n` +
              `UPDATE credit_ledger_balances SET balance = balance - ${issue.difference} ` +
              `WHERE user_id = (SELECT user_id FROM users WHERE id = '${issue.entityId.split(':')[0]}') ` +
              `AND token_id = ${issue.entityId.split(':')[1]};`
            );
          } else if (issue.difference < 0) {
            commands.push(
              `-- UNDERSTATED: Balance lower than actual by ${Math.abs(issue.difference)}\n` +
              `UPDATE credit_ledger_balances SET balance = balance + ${Math.abs(issue.difference)} ` +
              `WHERE user_id = (SELECT user_id FROM users WHERE id = '${issue.entityId.split(':')[0]}') ` +
              `AND token_id = ${issue.entityId.split(':')[1]};`
            );
          }
          break;

        case 'position':
          if (issue.difference > 0) {
            commands.push(
              `-- Position oversold by ${issue.difference}\n` +
              `UPDATE ownership_positions SET owned_quantity = owned_quantity + ${issue.difference} ` +
              `WHERE position_id = '${issue.entityId}';`
            );
          }
          break;

        case 'listing':
          if (issue.difference > 0) {
            commands.push(
              `-- Listing exceeds reservation by ${issue.difference}\n` +
              `UPDATE ledger_listings SET amount_remaining = ${issue.actual} ` +
              `WHERE id = '${issue.entityId}';`
            );
          }
          break;

        case 'transfer':
          if (issue.severity === 'P1' && issue.relatedTradeId) {
            commands.push(
              `-- Transfer missing for trade ${issue.relatedTradeId}\n` +
              `-- Execute credit transfer for trade ${issue.relatedTradeId} or mark as reconciled`
            );
          }
          break;
      }
    }

    return commands;
  }
}

export const reconciliationService = new ReconciliationService();
export default reconciliationService;