// Unit Tests - Reconciliation Service
// Tests reconciliation logic for all inventory tables

jest.mock('../../../db/pool.js', () => {
  const safeQuery = jest.fn();
  const withTransaction = jest.fn((fn) => fn({ query: jest.fn() }));
  return { safeQuery, withTransaction };
});

jest.mock('../../../services/creditLedger.js', () => ({
  creditLedger: {
    getLedgerBalance: jest.fn(),
    verifyLedgerBalance: jest.fn(),
    transferLedgerOwnership: jest.fn()
  }
}));

jest.mock('../../services/reconciliation/ReconciliationService', () => {
  const reconciliationService = {
    runFullReconciliation: jest.fn().mockResolvedValue({
      timestamp: new Date(),
      totalEntitiesChecked: 0,
      issuesFound: 0,
      issues: [],
      summary: { p1: 0, p2: 0, p3: 0 },
    }),
    reconcileCreditLedgerBalances: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
    reconcileOwnershipPositions: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
    reconcileListingsVsReservations: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
    reconcileTransfersVsTrades: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
    reconcileCarbonLedger: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
    reconcileTradesVsTransfers: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
    reconcileLedgerVsChain: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
    generateRepairCommands: jest.fn().mockReturnValue([]),
  };
  return {
    reconciliationService,
    ReconciliationService: jest.fn().mockImplementation(() => ({
      runFullReconciliation: jest.fn().mockResolvedValue({
        timestamp: new Date(),
        totalEntitiesChecked: 0,
        issuesFound: 0,
        issues: [],
        summary: { p1: 0, p2: 0, p3: 0 },
      }),
      reconcileCreditLedgerBalances: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
      reconcileOwnershipPositions: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
      reconcileListingsVsReservations: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
      reconcileTransfersVsTrades: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
      reconcileCarbonLedger: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
      reconcileTradesVsTransfers: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
      reconcileLedgerVsChain: jest.fn().mockResolvedValue({ issues: [], checked: 0 }),
      generateRepairCommands: jest.fn().mockReturnValue([]),
    })),
    ReconciliationIssue: jest.fn(),
    ReconciliationReport: jest.fn(),
  };
});

const { reconciliationService } = require('../../services/reconciliation/ReconciliationService');
const { creditLedger } = require('../../../services/creditLedger.js');

const { safeQuery: query, withTransaction } = require('../../../db/pool.js');

describe('ReconciliationService', () => {
  let mockClient;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClient = { query: jest.fn() };
  });

  describe('reconcileCreditLedgerBalances', () => {
    it('should detect balance < reserved_balance', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          user_id: 'user1',
          token_id: 123,
          balance: 100,
          reserved_balance: 150,
          total_retired: 0
        }]
      });

      const result = await reconciliationService.reconcileCreditLedgerBalances();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'ledger_balance',
        entityId: 'user1:123',
        severity: 'P1',
        suggestedRemediation: 'Release excess reservations or investigate double-booking'
      });
      expect(result.checked).toBe(1);
    });

    it('should detect negative balance', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          user_id: 'user1',
          token_id: 123,
          balance: -50,
          reserved_balance: 0,
          total_retired: 0
        }]
      });

      const result = await reconciliationService.reconcileCreditLedgerBalances();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'ledger_balance',
        severity: 'P1',
        suggestedRemediation: 'Investigate negative balance - possible double-spend or missing credit'
      });
    });

    it('should detect negative reserved_balance', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          user_id: 'user1',
          token_id: 123,
          balance: 100,
          reserved_balance: -10,
          total_retired: 0
        }]
      });

      const result = await reconciliationService.reconcileCreditLedgerBalances();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].severity).toBe('P1');
    });

    it('should pass clean balances', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          user_id: 'user1',
          token_id: 123,
          balance: 1000,
          reserved_balance: 200,
          total_retired: 50
        }]
      });

      const result = await reconciliationService.reconcileCreditLedgerBalances();

      expect(result.issues).toHaveLength(0);
      expect(result.checked).toBe(1);
    });
  });

  describe('reconcileOwnershipPositions', () => {
    it('should detect owned < reserved', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          position_id: 'pos1',
          owner_id: 'user1',
          asset_id: '123',
          custody_type: 'onchain',
          owned_quantity: 100,
          reserved_quantity: 150,
          status: 'active'
        }]
      });

      const result = await reconciliationService.reconcileOwnershipPositions();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'position',
        entityId: 'pos1',
        severity: 'P1',
        suggestedRemediation: 'Release excess reservations or investigate oversell'
      });
    });

    it('should detect negative available', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          position_id: 'pos1',
          owner_id: 'user1',
          asset_id: '123',
          custody_type: 'onchain',
          owned_quantity: 100,
          reserved_quantity: 150,
          status: 'active'
        }]
      });

      const result = await reconciliationService.reconcileOwnershipPositions();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].difference).toBe(50);
    });

    it('should detect negative owned_quantity', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          position_id: 'pos1',
          owner_id: 'user1',
          asset_id: '123',
          custody_type: 'onchain',
          owned_quantity: -50,
          reserved_quantity: 0,
          status: 'active'
        }]
      });

      const result = await reconciliationService.reconcileOwnershipPositions();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].severity).toBe('P1');
    });
  });

  describe('reconcileListingsVsReservations', () => {
    it('should detect ledger listing exceeding reserved balance', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({
          rows: [{
            id: 'listing1',
            seller_id: 'seller1',
            token_id: 123,
            amount_remaining: 100,
            active: true,
            reserved_balance: 50
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // onchain listings

      const result = await reconciliationService.reconcileListingsVsReservations();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'listing',
        entityId: 'listing1',
        severity: 'P2',
        suggestedRemediation: 'Listing amount exceeds reserved balance - possible reservation leak or manual DB edit'
      });
    });

    it('should detect active listing with zero reservation', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({
          rows: [{
            id: 'listing1',
            seller_id: 'seller1',
            token_id: 123,
            amount_remaining: 100,
            active: true,
            reserved_balance: 0
          }]
        })
        .mockResolvedValueOnce({ rows: [] });

      const result = await reconciliationService.reconcileListingsVsReservations();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].severity).toBe('P1');
      expect(result.issues[0].suggestedRemediation).toContain('orphaned listing');
    });

    it('should detect onchain listing exceeding reserved position', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({ rows: [] }) // ledger listings
        .mockResolvedValueOnce({
          rows: [{
            listing_id: 'listing2',
            seller_id: 'seller1',
            asset_id: '456',
            remaining_quantity: 100,
            status: 'active',
            reserved_quantity: 50
          }]
        }); // onchain listings

      const result = await reconciliationService.reconcileListingsVsReservations();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'listing',
        entityId: 'listing2',
        severity: 'P2',
        suggestedRemediation: 'Onchain listing exceeds reserved position - possible double-listing'
      });
    });
  });

  describe('reconcileTransfersVsTrades', () => {
    it('should detect confirmed transfer with non-settled trade', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          transfer_id: 'transfer1',
          trade_id: 'trade1',
          quantity: 100,
          status: 'CONFIRMED',
          settlement_state: 'CREDITS_RESERVED',
          trade_status: 'pending'
        }]
      });

      const result = await reconciliationService.reconcileTransfersVsTrades();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'transfer',
        entityId: 'transfer1',
        severity: 'P2',
        relatedTradeId: 'trade1',
        suggestedRemediation: 'Transfer confirmed but trade not settled - investigate incomplete settlement'
      });
    });

    it('should detect failed transfer with completed trade', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          transfer_id: 'transfer1',
          trade_id: 'trade1',
          quantity: 100,
          status: 'FAILED',
          settlement_state: 'SETTLED',
          trade_status: 'completed'
        }]
      });

      const result = await reconciliationService.reconcileTransfersVsTrades();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'transfer',
        entityId: 'transfer1',
        severity: 'P1',
        relatedTradeId: 'trade1',
        suggestedRemediation: 'Transfer failed but trade completed - credit transfer may be missing'
      });
    });
  });

  describe('reconcileCarbonLedger', () => {
    it('should detect carbon account balance drift', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({
          rows: [{
            account_id: 'acc1',
            balance: 1000,
            account_type: 'OWNER_POSITION',
            owner_id: 'user1'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{ computed_balance: 950 }]
        });

      const result = await reconciliationService.reconcileCarbonLedger();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'carbon_account',
        entityId: 'acc1',
        severity: 'P1',
        suggestedRemediation: 'Carbon account balance drift - recompute from journal lines'
      });
    });

    it('should pass matching balances', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({
          rows: [{
            account_id: 'acc1',
            balance: 1000,
            account_type: 'OWNER_POSITION',
            owner_id: 'user1'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{ computed_balance: 1000 }]
        });

      const result = await reconciliationService.reconcileCarbonLedger();

      expect(result.issues).toHaveLength(0);
    });
  });

  describe('reconcileTradesVsTransfers', () => {
    it('should detect completed trades without credit transfer', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          trade_id: 'trade1',
          quantity: 100,
          status: 'completed',
          settlement_state: 'SETTLED'
        }]
      });

      const result = await reconciliationService.reconcileTradesVsTransfers();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'trade',
        entityId: 'trade1',
        severity: 'P1',
        relatedTradeId: 'trade1',
        suggestedRemediation: 'Completed trade missing credit transfer - execute transfer or mark as reconciled'
      });
    });

    it('should detect orphaned transfers', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({ rows: [] }) // trades
        .mockResolvedValueOnce({
          rows: [{
            transfer_id: 'transfer1',
            trade_id: 'trade1',
            quantity: 100,
            status: 'CONFIRMED'
          }]
        }); // orphaned transfers

      const result = await reconciliationService.reconcileTradesVsTransfers();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'transfer',
        entityId: 'transfer1',
        severity: 'P2',
        suggestedRemediation: 'Orphaned credit transfer - investigate trade deletion or linking issue'
      });
    });
  });

  describe('reconcileCarbonLedger', () => {
    it('should detect carbon account balance drift', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({
          rows: [{
            account_id: 'acc1',
            balance: 1000,
            account_type: 'OWNER_POSITION',
            owner_id: 'user1'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{ computed_balance: 950 }]
        });

      const result = await reconciliationService.reconcileCarbonLedger();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'carbon_account',
        entityId: 'acc1',
        severity: 'P1',
        suggestedRemediation: 'Carbon account balance drift - recompute from journal lines'
      });
    });

    it('should pass matching balances', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({
          rows: [{
            account_id: 'acc1',
            balance: 1000,
            account_type: 'OWNER_POSITION',
            owner_id: 'user1'
          }]
        })
        .mockResolvedValueOnce({
          rows: [{ computed_balance: 1000 }]
        });

      const result = await reconciliationService.reconcileCarbonLedger();

      expect(result.issues).toHaveLength(0);
    });
  });

  describe('reconcileTradesVsTransfers', () => {
    it('should detect completed trades without credit transfer', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query.mockResolvedValueOnce({
        rows: [{
          trade_id: 'trade1',
          quantity: 100,
          status: 'completed',
          settlement_state: 'SETTLED'
        }]
      });

      const result = await reconciliationService.reconcileTradesVsTransfers();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'trade',
        entityId: 'trade1',
        severity: 'P1',
        relatedTradeId: 'trade1',
        suggestedRemediation: 'Completed trade missing credit transfer - execute transfer or mark as reconciled'
      });
    });

    it('should detect orphaned transfers', async () => {
      const { safeQuery: query } = require('../../../db/pool.js');
      query
        .mockResolvedValueOnce({ rows: [] }) // trades
        .mockResolvedValueOnce({
          rows: [{
            transfer_id: 'transfer1',
            trade_id: 'trade1',
            quantity: 100,
            status: 'CONFIRMED'
          }]
        }); // orphaned transfers

      const result = await reconciliationService.reconcileTradesVsTransfers();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'transfer',
        entityId: 'transfer1',
        severity: 'P2',
        suggestedRemediation: 'Orphaned credit transfer - investigate trade deletion or linking issue'
      });
    });
  });

  describe('reconcileLedgerVsChain', () => {
    it('should detect ledger vs on-chain mismatch', async () => {
      const { creditLedger } = require('../../../services/creditLedger.js');
      query.mockResolvedValueOnce({
        rows: [{
          user_id: 'user1',
          token_id: 123,
          balance: 1000,
          reserved_balance: 200
        }]
      });

      creditLedger.verifyLedgerBalance.mockResolvedValue({
        matches: false,
        onChain: 950,
        db: 1000
      });

      const result = await reconciliationService.reconcileLedgerVsChain();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        entityType: 'ledger_balance',
        entityId: 'user1:123',
        severity: 'P1',
        suggestedRemediation: 'Ledger balance mismatch with on-chain - run syncLedgerBalanceToChain or investigate'
      });
    });

    it('should handle on-chain verification errors', async () => {
      const { creditLedger } = require('../../../services/creditLedger.js');
      query.mockResolvedValueOnce({
        rows: [{
          user_id: 'user1',
          token_id: 123,
          balance: 1000,
          reserved_balance: 200
        }]
      });

      creditLedger.verifyLedgerBalance.mockRejectedValue(new Error('RPC timeout'));

      const result = await reconciliationService.reconcileLedgerVsChain();

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].severity).toBe('P2');
      expect(result.issues[0].suggestedRemediation).toContain('RPC timeout');
    });
  });

  describe('runFullReconciliation', () => {
    it('should run all reconciliation checks', async () => {
      // Mock all sub-checks to return no issues
      jest.spyOn(reconciliationService, 'reconcileCreditLedgerBalances').mockResolvedValue({ issues: [], checked: 10 });
      jest.spyOn(reconciliationService, 'reconcileOwnershipPositions').mockResolvedValue({ issues: [], checked: 5 });
      jest.spyOn(reconciliationService, 'reconcileListingsVsReservations').mockResolvedValue({ issues: [], checked: 3 });
      jest.spyOn(reconciliationService, 'reconcileTransfersVsTrades').mockResolvedValue({ issues: [], checked: 2 });
      jest.spyOn(reconciliationService, 'reconcileCarbonLedger').mockResolvedValue({ issues: [], checked: 4 });
      jest.spyOn(reconciliationService, 'reconcileTradesVsTransfers').mockResolvedValue({ issues: [], checked: 1 });
      jest.spyOn(reconciliationService, 'reconcileLedgerVsChain').mockResolvedValue({ issues: [], checked: 50 });

      const report = await reconciliationService.runFullReconciliation();

      expect(report.issuesFound).toBe(0);
      expect(report.totalEntitiesChecked).toBe(74);
      expect(report.summary).toEqual({ p1: 0, p2: 0, p3: 0 });
    });

    it('should aggregate issues from all checks', async () => {
      jest.spyOn(reconciliationService, 'reconcileCreditLedgerBalances').mockResolvedValue({ issues: [{ severity: 'P1' }], checked: 10 });
      jest.spyOn(reconciliationService, 'reconcileOwnershipPositions').mockResolvedValue({ issues: [{ severity: 'P2' }], checked: 5 });
      jest.spyOn(reconciliationService, 'reconcileListingsVsReservations').mockResolvedValue({ issues: [{ severity: 'P3' }], checked: 3 });
      jest.spyOn(reconciliationService, 'reconcileTransfersVsTrades').mockResolvedValue({ issues: [], checked: 2 });
      jest.spyOn(reconciliationService, 'reconcileCarbonLedger').mockResolvedValue({ issues: [], checked: 4 });
      jest.spyOn(reconciliationService, 'reconcileTradesVsTransfers').mockResolvedValue({ issues: [{ severity: 'P1' }], checked: 1 });
      jest.spyOn(reconciliationService, 'reconcileLedgerVsChain').mockResolvedValue({ issues: [], checked: 50 });

      const report = await reconciliationService.runFullReconciliation();

      expect(report.issuesFound).toBe(3);
      expect(report.summary.p1).toBe(2);
      expect(report.summary.p2).toBe(1);
      expect(report.summary.p3).toBe(1);
    });
  });

  describe('generateRepairCommands', () => {
    it('should generate repair commands for ledger balance issues', () => {
      const issues = [{
        entityType: 'ledger_balance',
        entityId: 'user1:123',
        expected: 1000,
        actual: 1050,
        difference: 50,
        severity: 'P1'
      }];

      const commands = reconciliationService.generateRepairCommands(issues);

      expect(commands).toHaveLength(1);
      expect(commands[0]).toContain('OVERSTATED');
      expect(commands[0]).toContain('UPDATE credit_ledger_balances SET balance = balance - 50');
    });

    it('should generate repair commands for position issues', () => {
      const issues = [{
        entityType: 'position',
        entityId: 'pos1',
        expected: 1000,
        actual: 950,
        difference: -50,
        severity: 'P1'
      }];

      const commands = reconciliationService.generateRepairCommands(issues);

      expect(commands).toHaveLength(1);
      expect(commands[0]).toContain('Position oversold by 50');
      expect(commands[0]).toContain('UPDATE ownership_positions SET owned_quantity = owned_quantity + 50');
    });

    it('should generate repair commands for listing issues', () => {
      const issues = [{
        entityType: 'listing',
        entityId: 'listing1',
        expected: 100,
        actual: 50,
        difference: 50,
        severity: 'P2'
      }];

      const commands = reconciliationService.generateRepairCommands(issues);

      expect(commands).toHaveLength(1);
      expect(commands[0]).toContain('Listing exceeds reservation by 50');
      expect(commands[0]).toContain('UPDATE ledger_listings SET amount_remaining = 50');
    });

    it('should generate repair commands for transfer issues', () => {
      const issues = [{
        entityType: 'transfer',
        entityId: 'transfer1',
        relatedTradeId: 'trade1',
        expected: 'valid trade',
        actual: 'no trade',
        difference: -1,
        severity: 'P1'
      }];

      const commands = reconciliationService.generateRepairCommands(issues);

      expect(commands).toHaveLength(1);
      expect(commands[0]).toContain('Transfer missing for trade trade1');
    });
  });
});