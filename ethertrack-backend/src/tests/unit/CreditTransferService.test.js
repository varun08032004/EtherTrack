// Unit Tests - Credit Transfer Service
// Tests idempotency, retry logic, compensation, and transfer execution

jest.unmock('../../services/credit-transfer/CreditTransferService');
jest.unmock('../../services/credit-transfer/CreditTransferService.ts');

jest.mock('ethers', () => ({
  keccak256: jest.fn((val) => '0x' + '0'.repeat(64)),
  toUtf8Bytes: jest.fn((val) => new TextEncoder().encode(val)),
  ethers: {
    keccak256: jest.fn((val) => '0x' + '0'.repeat(64)),
    toUtf8Bytes: jest.fn((val) => new TextEncoder().encode(val))
  },
}));

const mockDecimalInstance = {
  toNumber: jest.fn(() => 0),
  toString: jest.fn(() => '0'),
  toFixed: jest.fn(() => '0'),
  plus: jest.fn(() => mockDecimalInstance),
  minus: jest.fn(() => mockDecimalInstance),
  times: jest.fn(() => mockDecimalInstance),
  div: jest.fn(() => mockDecimalInstance),
  lt: jest.fn(() => false),
  lte: jest.fn(() => false),
  gt: jest.fn(() => false),
  gte: jest.fn(() => false),
  eq: jest.fn(() => false),
  isZero: jest.fn(() => false),
  isPositive: jest.fn(() => false),
  isNegative: jest.fn(() => false),
  valueOf: jest.fn(() => 0),
  toNumber: jest.fn(() => 0),
};

const MockDecimal = jest.fn((val) => {
  const num = typeof val === 'number' ? val : parseFloat(val);
  return {
    toNumber: () => num,
    toString: () => num.toString(),
    toFixed: (dp) => num.toFixed(dp),
    plus: (other) => mockDecimalInstance,
    minus: (other) => mockDecimalInstance,
    times: (other) => mockDecimalInstance,
    div: (other) => mockDecimalInstance,
    lt: (other) => num < (other?.valueOf?.() ?? 0),
    lte: (other) => num <= (other?.valueOf?.() ?? 0),
    gt: (other) => num > (other?.valueOf?.() ?? 0),
    gte: (other) => num >= (other?.valueOf?.() ?? 0),
    eq: (other) => num === (other?.valueOf?.() ?? 0),
    isZero: () => num === 0,
    isPositive: () => num > 0,
    isNegative: () => num < 0,
    valueOf: () => num,
    toNumber: () => num,
  };
});

MockDecimal.set = jest.fn();
MockDecimal.ROUND_HALF_UP = 4;

jest.mock('decimal.js', () => MockDecimal);

jest.mock('../../../db/pool.js', () => ({
  safeQuery: jest.fn(),
  withTransaction: jest.fn((fn) => fn({ query: jest.fn() }))
}));

jest.mock('../../services/custody', () => ({
  CustodyAdapterFactory: {
    getAdapter: jest.fn()
  }
}));

const { safeQuery: query, withTransaction } = require('../../../db/pool.js');
const { CustodyAdapterFactory } = require('../../services/custody');
const { CreditTransferService } = require('../../services/credit-transfer/CreditTransferService');

describe('CreditTransferService', () => {
  let mockClient;
  let mockLedgerAdapter;
  let mockOnChainAdapter;

  beforeEach(() => {
    jest.resetAllMocks();
    mockClient = { query: jest.fn() };
    withTransaction.mockImplementation(async (fn) => fn(mockClient));
    
    // Single adapter for 'ledger' with both sell and buy methods
    mockLedgerAdapter = {
      executeSell: jest.fn(),
      executeBuy: jest.fn()
    };
    mockOnChainAdapter = {
      executeSell: jest.fn(),
      executeBuy: jest.fn()
    };
    
    CustodyAdapterFactory.getAdapter.mockImplementation((type) => {
      if (type === 'ledger') return mockLedgerAdapter;
      return mockOnChainAdapter;
    });
  });

  describe('executeTransfer', () => {
    it('should return operations if transfer already confirmed', async () => {
      const mockTrade = {
        creditTransferId: 'transfer1',
        tradeId: 'trade1',
        sellerId: 'seller1',
        buyerId: 'buyer1',
        assetId: 'asset1',
        quantity: 100,
        sellerCustodyType: 'ledger',
        buyerCustodyType: 'ledger',
        idempotencyKey: 'idem1'
      };

      // First call: getCreditTransfer by transfer_id returns CONFIRMED
      query.mockResolvedValueOnce({
        rows: [{
          transfer_id: 'transfer1',
          trade_id: 'trade1',
          asset_id: 'asset1',
          quantity: 100,
          from_custody_type: 'ledger',
          to_custody_type: 'ledger',
          status: 'CONFIRMED',
          idempotency_key: 'idem1',
          created_at: new Date(),
          completed_at: new Date(),
          updated_at: new Date()
        }]
      });

      // Second call: getTransferOperations returns operations
      query.mockResolvedValueOnce({
        rows: [{
          operation_id: 'op1',
          transfer_id: 'transfer1',
          type: 'LEDGER_SELL',
          custody_type: 'ledger',
          from_address: 'seller1',
          to_address: null,
          blockchain_tx_hash: null,
          blockchain_log_index: null,
          chain_id: 80001,
          contract_address: '0xledger',
          status: 'SUBMITTED',
          error_message: null,
          created_at: new Date(),
          confirmed_at: null
        }]
      });

      const result = await new CreditTransferService().executeTransfer(mockTrade);

      expect(result).toHaveLength(1);
      expect(result[0].type).toBe('LEDGER_SELL');
    });

    it('should create new transfer record and execute ledger-to-ledger', async () => {
      const mockTrade = {
        creditTransferId: 'transfer1',
        tradeId: 'trade1',
        sellerId: 'seller1',
        buyerId: 'buyer1',
        assetId: 'asset1',
        quantity: 100,
        sellerCustodyType: 'ledger',
        buyerCustodyType: 'ledger',
        idempotencyKey: 'idem1'
      };

      // First call: getCreditTransfer by transfer_id returns null
      query.mockResolvedValueOnce({ rows: [] });

      // ensureTransferRecord calls:
      // 1. SELECT by idempotency_key - returns empty
      query.mockResolvedValueOnce({ rows: [] });
      // 2. INSERT with RETURNING * - returns the created transfer
      query.mockResolvedValueOnce({ rows: [{
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });
      // 3. SELECT by transfer_id - returns the transfer
      query.mockResolvedValueOnce({ rows: [{
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });

      // UPDATE transfer to CONFIRMED (inside withTransaction)
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      mockLedgerAdapter.executeSell.mockResolvedValue({
        operationId: 'op1',
        transferId: 'transfer1',
        type: 'LEDGER_SELL',
        custodyType: 'ledger',
        fromAddress: 'seller1',
        toAddress: null,
        blockchainTxHash: null,
        blockchainLogIndex: null,
        chainId: 80001,
        contractAddress: '0xledger',
        status: 'SUBMITTED',
        errorMessage: null,
        createdAt: new Date(),
        confirmedAt: null
      });

      mockLedgerAdapter.executeBuy.mockResolvedValue({
        operationId: 'op2',
        transferId: 'transfer1',
        type: 'LEDGER_BUY',
        custodyType: 'ledger',
        fromAddress: null,
        toAddress: 'buyer1',
        blockchainTxHash: null,
        blockchainLogIndex: null,
        chainId: 80001,
        contractAddress: '0xledger',
        status: 'SUBMITTED',
        errorMessage: null,
        createdAt: new Date(),
        confirmedAt: null
      });

      const result = await new CreditTransferService().executeTransfer(mockTrade);

      expect(result).toHaveLength(2);
      expect(result[0].type).toBe('LEDGER_SELL');
      expect(result[1].type).toBe('LEDGER_BUY');
      expect(mockLedgerAdapter.executeSell).toHaveBeenCalled();
      expect(mockLedgerAdapter.executeBuy).toHaveBeenCalled();
    });

    it('should handle onchain-to-ledger transfer', async () => {
      const mockTrade = {
        creditTransferId: 'transfer1',
        tradeId: 'trade1',
        sellerId: 'seller1',
        buyerId: 'buyer1',
        assetId: 'asset1',
        quantity: 100,
        sellerCustodyType: 'onchain',
        buyerCustodyType: 'ledger',
        idempotencyKey: 'idem1',
        chainTxHash: '0x123',
        chainLogIndex: 1
      };

      // getCreditTransfer by transfer_id returns null
      query.mockResolvedValueOnce({ rows: [] });

      // ensureTransferRecord calls:
      query.mockResolvedValueOnce({ rows: [] }); // SELECT by idempotency_key
      query.mockResolvedValueOnce({ rows: [{ // INSERT with RETURNING
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'onchain',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });
      query.mockResolvedValueOnce({ rows: [{ // SELECT by transfer_id
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'onchain',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });

      // UPDATE transfer to CONFIRMED
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      mockLedgerAdapter.executeBuy.mockResolvedValue({
        operationId: 'op1',
        transferId: 'transfer1',
        type: 'LEDGER_BUY',
        custodyType: 'ledger',
        fromAddress: null,
        toAddress: 'buyer1',
        blockchainTxHash: null,
        blockchainLogIndex: null,
        chainId: 80001,
        contractAddress: '0xledger',
        status: 'SUBMITTED',
        errorMessage: null,
        createdAt: new Date(),
        confirmedAt: null
      });

      const result = await new CreditTransferService().executeTransfer(mockTrade);

      expect(result).toHaveLength(2);
      expect(result[0].type).toBe('ESCROW_RELEASE');
      expect(result[1].type).toBe('LEDGER_BUY');
    });

    it('should handle ledger-to-onchain transfer', async () => {
      const mockTrade = {
        creditTransferId: 'transfer1',
        tradeId: 'trade1',
        sellerId: 'seller1',
        buyerId: 'buyer1',
        assetId: 'asset1',
        quantity: 100,
        sellerCustodyType: 'ledger',
        buyerCustodyType: 'onchain',
        idempotencyKey: 'idem1',
        chainTxHash: '0x456',
        chainLogIndex: 2
      };

      query.mockResolvedValueOnce({ rows: [] }); // getCreditTransfer
      query.mockResolvedValueOnce({ rows: [] }); // SELECT by idempotency_key
      query.mockResolvedValueOnce({ rows: [{ // INSERT with RETURNING
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'onchain',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });
      query.mockResolvedValueOnce({ rows: [{ // SELECT by transfer_id
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'onchain',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });

      mockClient.query.mockResolvedValueOnce({ rows: [] }); // UPDATE to CONFIRMED

      mockLedgerAdapter.executeSell.mockResolvedValue({
        operationId: 'op1',
        transferId: 'transfer1',
        type: 'LEDGER_SELL',
        custodyType: 'ledger',
        fromAddress: 'seller1',
        toAddress: null,
        blockchainTxHash: null,
        blockchainLogIndex: null,
        chainId: 80001,
        contractAddress: '0xledger',
        status: 'SUBMITTED',
        errorMessage: null,
        createdAt: new Date(),
        confirmedAt: null
      });

      const result = await new CreditTransferService().executeTransfer(mockTrade);

      expect(result).toHaveLength(2);
      expect(result[0].type).toBe('LEDGER_SELL');
      expect(result[1].type).toBe('ERC1155_TRANSFER');
    });

    it('should throw on unsupported custody combination', async () => {
      const mockTrade = {
        creditTransferId: 'transfer1',
        tradeId: 'trade1',
        sellerId: 'seller1',
        buyerId: 'buyer1',
        assetId: 'asset1',
        quantity: 100,
        sellerCustodyType: 'unknown',
        buyerCustodyType: 'ledger',
        idempotencyKey: 'idem1'
      };

      query.mockResolvedValueOnce({ rows: [] }); // getCreditTransfer
      query.mockResolvedValueOnce({ rows: [] }); // SELECT by idempotency_key
      query.mockResolvedValueOnce({ rows: [{ // INSERT with RETURNING
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'unknown',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });
      query.mockResolvedValueOnce({ rows: [{ // SELECT by transfer_id
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'unknown',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });

      await expect(new CreditTransferService().executeTransfer(mockTrade))
        .rejects.toThrow('Unsupported custody type combination');
    });
  });

  describe('retry logic', () => {
    it('should retry failed operations up to MAX_RETRIES', async () => {
      const mockTrade = {
        creditTransferId: 'transfer1',
        tradeId: 'trade1',
        sellerId: 'seller1',
        buyerId: 'buyer1',
        assetId: 'asset1',
        quantity: 100,
        sellerCustodyType: 'ledger',
        buyerCustodyType: 'ledger',
        idempotencyKey: 'idem1'
      };

      query.mockResolvedValueOnce({ rows: [] }); // getCreditTransfer
      query.mockResolvedValueOnce({ rows: [] }); // SELECT by idempotency_key
      query.mockResolvedValueOnce({ rows: [{ // INSERT with RETURNING
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });
      query.mockResolvedValueOnce({ rows: [{ // SELECT by transfer_id
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });

      mockClient.query.mockResolvedValueOnce({ rows: [] }); // UPDATE to CONFIRMED

      // Fail first 2 attempts, succeed on 3rd
      mockLedgerAdapter.executeSell
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockResolvedValueOnce({
          operationId: 'op1',
          transferId: 'transfer1',
          type: 'LEDGER_SELL',
          custodyType: 'ledger',
          status: 'SUBMITTED'
        });

      mockLedgerAdapter.executeBuy.mockResolvedValue({
        operationId: 'op2',
        transferId: 'transfer1',
        type: 'LEDGER_BUY',
        custodyType: 'ledger',
        status: 'SUBMITTED'
      });

      const result = await new CreditTransferService().executeTransfer(mockTrade);

      expect(result).toHaveLength(2);
      expect(mockLedgerAdapter.executeSell).toHaveBeenCalledTimes(3);
    });

    it('should fail after MAX_RETRIES exhausted', async () => {
      const mockTrade = {
        creditTransferId: 'transfer1',
        tradeId: 'trade1',
        sellerId: 'seller1',
        buyerId: 'buyer1',
        assetId: 'asset1',
        quantity: 100,
        sellerCustodyType: 'ledger',
        buyerCustodyType: 'ledger',
        idempotencyKey: 'idem1'
      };

      query.mockResolvedValueOnce({ rows: [] }); // getCreditTransfer
      query.mockResolvedValueOnce({ rows: [] }); // SELECT by idempotency_key
      query.mockResolvedValueOnce({ rows: [{ // INSERT with RETURNING
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });
      query.mockResolvedValueOnce({ rows: [{ // SELECT by transfer_id
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });

      mockLedgerAdapter.executeSell.mockRejectedValue(new Error('Persistent error'));

      await expect(new CreditTransferService().executeTransfer(mockTrade))
        .rejects.toThrow('executeLedgerToLedgerTransfer:SELL failed after 3 attempts');
    });
  });

describe('compensation', () => {
    it('should compensate failed transfer', async () => {
      const transferId = 'transfer1';
      const error = new Error('Transfer failed');

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // UPDATE transfer status
        .mockResolvedValueOnce({ rows: [] }) // UPDATE operations
        .mockResolvedValueOnce({ rows: [] }); // INSERT compensation_dead_letter

      await new CreditTransferService().compensateFailedTransfer(transferId, new Error('Transfer failed'));

      expect(mockClient.query).toHaveBeenCalledTimes(3);
    });
  });

  describe('getCreditTransfer', () => {
    it('should return transfer if exists', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          transfer_id: 'transfer1',
          trade_id: 'trade1',
          asset_id: 'asset1',
          quantity: 100,
          from_custody_type: 'ledger',
          to_custody_type: 'ledger',
          status: 'CONFIRMED',
          idempotency_key: 'idem1',
          created_at: new Date(),
          completed_at: new Date(),
          updated_at: new Date()
        }]
      });

      const result = await new CreditTransferService().getCreditTransfer('transfer1');

      expect(result).toEqual({
        transferId: 'transfer1',
        tradeId: 'trade1',
        assetId: 'asset1',
        quantity: 100,
        fromCustodyType: 'ledger',
        toCustodyType: 'ledger',
        status: 'CONFIRMED',
        idempotencyKey: 'idem1',
        createdAt: expect.any(Date),
        completedAt: expect.any(Date),
        updatedAt: expect.any(Date)
      });
    });

    it('should return null if not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const result = await new CreditTransferService().getCreditTransfer('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('getTransferOperations', () => {
    it('should return operations for a transfer', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          operation_id: 'op1',
          transfer_id: 'transfer1',
          type: 'LEDGER_SELL',
          custody_type: 'ledger',
          from_address: 'seller1',
          to_address: null,
          blockchain_tx_hash: null,
          blockchain_log_index: null,
          chain_id: 80001,
          contract_address: '0xledger',
          status: 'SUBMITTED',
          error_message: null,
          created_at: new Date(),
          confirmed_at: null
        }]
      });

      const result = await new CreditTransferService().getTransferOperations('transfer1');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        operationId: 'op1',
        transferId: 'transfer1',
        type: 'LEDGER_SELL',
        custodyType: 'ledger',
        fromAddress: 'seller1',
        toAddress: null,
        blockchainTxHash: null,
        blockchainLogIndex: null,
        chainId: 80001,
        contractAddress: '0xledger',
        status: 'SUBMITTED',
        errorMessage: null,
        createdAt: expect.any(Date),
        confirmedAt: null
      });
    });
  });

  describe('getTransfersByTrade', () => {
    it('should return transfers for a trade', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          transfer_id: 'transfer1',
          trade_id: 'trade1',
          asset_id: 'asset1',
          quantity: 100,
          from_custody_type: 'ledger',
          to_custody_type: 'ledger',
          status: 'CONFIRMED',
          idempotency_key: 'idem1',
          created_at: new Date(),
          completed_at: new Date(),
          updated_at: new Date()
        }]
      });

      const result = await new CreditTransferService().getTransfersByTrade('trade1');

      expect(result).toHaveLength(1);
      expect(result[0].tradeId).toBe('trade1');
    });
  });

  describe('retryTransfer', () => {
    it('should retry a failed transfer', async () => {
      const mockTransfer = {
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'FAILED',
        idempotency_key: 'idem1',
        created_at: new Date(),
        completed_at: null,
        updated_at: new Date()
      };

      const mockTrade = {
        id: 'trade1',
        seller_id: 'seller1',
        buyer_id: 'buyer1',
        asset_id: 'asset1',
        quantity: 100,
        seller_custody_type: 'ledger',
        buyer_custody_type: 'ledger',
        settlement_state: 'CREDITS_RESERVED',
        status: 'pending',
        idempotency_key: 'idem1'
      };

      // retryTransfer calls:
      // 1. getCreditTransfer (query)
      query.mockResolvedValueOnce({ rows: [mockTransfer] });
      // 2. UPDATE transfer status to PENDING (query)
      query.mockResolvedValueOnce({ rows: [] });
      // 3. UPDATE operations to PENDING (query)
      query.mockResolvedValueOnce({ rows: [] });
      // 4. get trade from trades table (query)
      query.mockResolvedValueOnce({ rows: [mockTrade] });

      // executeTransfer calls (inside retryTransfer):
      // 5. getCreditTransfer by transfer_id (query) - returns null since it was reset to PENDING
      query.mockResolvedValueOnce({ rows: [] });
      // 6. ensureTransferRecord - SELECT by idempotency_key (query)
      query.mockResolvedValueOnce({ rows: [] });
      // 7. ensureTransferRecord - INSERT with RETURNING (query)
      query.mockResolvedValueOnce({ rows: [{
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });
      // 8. ensureTransferRecord - SELECT by transfer_id (query)
      query.mockResolvedValueOnce({ rows: [{
        transfer_id: 'transfer1',
        trade_id: 'trade1',
        asset_id: 'asset1',
        quantity: 100,
        from_custody_type: 'ledger',
        to_custody_type: 'ledger',
        status: 'PENDING',
        idempotency_key: 'idem1',
        created_at: new Date(),
        updated_at: new Date()
      }] });

      // 9. UPDATE transfer to CONFIRMED (mockClient.query inside withTransaction)
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      mockLedgerAdapter.executeSell.mockResolvedValue({});
      mockLedgerAdapter.executeBuy.mockResolvedValue({});

      const result = await new CreditTransferService().retryTransfer('transfer1');

      expect(result).toHaveLength(2);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE credit_transfers SET status = \'PENDING\''),
        ['transfer1']
      );
    });
  });
});