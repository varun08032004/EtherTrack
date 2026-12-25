// Unit Tests - Inventory Service
// Tests inventory management, reservations, transfers, and reconciliation

jest.mock('ethers', () => ({
  keccak256: jest.fn((val) => '0x' + '0'.repeat(64)),
  toUtf8Bytes: jest.fn((val) => new TextEncoder().encode(val)),
  ethers: {
    keccak256: jest.fn((val) => '0x' + '0'.repeat(64)),
    toUtf8Bytes: jest.fn((val) => new TextEncoder().encode(val))
  }
}));

// Mock Decimal.js with proper constructor and static methods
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

// Mock dependencies
jest.mock('../../../db/pool.js', () => ({
  safeQuery: jest.fn(),
  withTransaction: jest.fn((fn) => fn({ query: jest.fn() }))
}));

jest.mock('../../../services/creditLedger.js', () => ({
  creditLedger: {
    getLedgerBalance: jest.fn(),
    transferLedgerOwnership: jest.fn(),
    verifyLedgerBalance: jest.fn(),
    computeUserIdHash: jest.fn(),
    getOrCreateUserIdHash: jest.fn(),
    logOwnershipChangeOnChain: jest.fn()
  }
}));

const { inventoryService } = require('../../services/inventory/InventoryService.ts');
const { creditLedger } = require('../../../services/creditLedger.js');
const Decimal = require('decimal.js');
const { safeQuery: query, withTransaction } = require('../../../db/pool.js');

// Set up Decimal precision
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

describe('InventoryService', () => {
  let mockClient;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClient = {
      query: jest.fn()
    };
    withTransaction.mockImplementation(async (fn) => fn(mockClient));
  });

  describe('reserveCredits', () => {
    it('should reserve credits successfully', async () => {
      const userId = 'user1';
      const assetId = 'asset1';
      const quantity = 100;
      const listingId = 'listing1';

      query
        .mockResolvedValueOnce({ rows: [{ user_id: userId, asset_id: assetId, available_balance: 200 }] })
        .mockResolvedValueOnce({ rows: [] });

      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const result = await inventoryService.reserveCredits(userId, assetId, quantity, listingId);

      expect(result).toEqual({
        reservationId: expect.any(String),
        userId,
        assetId,
        quantity,
        listingId,
        status: 'RESERVED',
        createdAt: expect.any(Date),
        expiresAt: expect.any(Date)
      });
    });

    it('should throw if insufficient balance', async () => {
      const userId = 'user1';
      const assetId = 'asset1';
      const quantity = 100;

      query.mockResolvedValueOnce({ rows: [{ user_id: userId, asset_id: assetId, available_balance: 50 }] });

      await expect(inventoryService.reserveCredits(userId, assetId, quantity))
        .rejects.toThrow('Insufficient available balance');
    });

    it('should throw if user asset not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      await expect(inventoryService.reserveCredits('user1', 'asset1', 100))
        .rejects.toThrow('User asset not found');
    });
  });

  describe('releaseReservation', () => {
    it('should release reservation successfully', async () => {
      const reservationId = 'res1';

      query
        .mockResolvedValueOnce({ rows: [{ reservation_id: reservationId, user_id: 'user1', asset_id: 'asset1', quantity: 100, status: 'RESERVED', listing_id: 'listing1' }] })
        .mockResolvedValueOnce({ rows: [] });

      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await inventoryService.releaseReservation(reservationId);

      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE credit_reservations SET status = \'RELEASED\''),
        [reservationId]
      );
    });

    it('should throw if reservation not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      await expect(inventoryService.releaseReservation('nonexistent'))
        .rejects.toThrow('Reservation not found');
    });
  });

  describe('confirmReservation', () => {
    it('should confirm reservation successfully', async () => {
      const reservationId = 'res1';

      query
        .mockResolvedValueOnce({ rows: [{ reservation_id: reservationId, user_id: 'user1', asset_id: 'asset1', quantity: 100, status: 'RESERVED', listing_id: 'listing1' }] })
        .mockResolvedValueOnce({ rows: [] });

      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await inventoryService.confirmReservation(reservationId);

      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE credit_reservations SET status = \'CONFIRMED\''),
        [reservationId]
      );
    });
  });

  describe('commitReservation', () => {
    it('should commit reservation and transfer credits', async () => {
      const reservationId = 'res1';
      const buyerId = 'buyer1';

      query
        .mockResolvedValueOnce({ rows: [{ reservation_id: reservationId, user_id: 'seller1', asset_id: 'asset1', quantity: 100, status: 'CONFIRMED' }] })
        .mockResolvedValueOnce({ rows: [] });

      creditLedger.transferLedgerOwnership.mockResolvedValue({});

      mockClient.query.mockResolvedValueOnce({ rows: [] });
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await inventoryService.commitReservation(reservationId, buyerId);

      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE credit_reservations SET status = \'COMMITTED\''),
        [reservationId]
      );
      expect(creditLedger.transferLedgerOwnership).toHaveBeenCalledWith('seller1', buyerId, 'asset1', 100);
    });
  });

  describe('getAvailableBalance', () => {
    it('should return available balance', async () => {
      query.mockResolvedValueOnce({ rows: [{ user_id: 'user1', asset_id: 'asset1', available_balance: 150 }] });

      const result = await inventoryService.getAvailableBalance('user1', 'asset1');

      expect(result).toBe(150);
    });

    it('should return 0 if no record found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const result = await inventoryService.getAvailableBalance('user1', 'asset1');

      expect(result).toBe(0);
    });
  });

  describe('getUserAssets', () => {
    it('should return user assets with reservations', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { user_id: 'user1', asset_id: 'asset1', total_balance: 200, reserved_balance: 50, available_balance: 150 },
          { user_id: 'user1', asset_id: 'asset2', total_balance: 100, reserved_balance: 0, available_balance: 100 }
        ]
      });

      const result = await inventoryService.getUserAssets('user1');

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        assetId: 'asset1',
        totalBalance: 200,
        reservedBalance: 50,
        availableBalance: 150
      });
    });
  });

  describe('expireReservations', () => {
    it('should expire old reservations', async () => {
      query
        .mockResolvedValueOnce({ rows: [{ reservation_id: 'res1', user_id: 'user1', asset_id: 'asset1', quantity: 100, listing_id: 'listing1' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const result = await inventoryService.expireReservations();

      expect(result).toBe(1);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE credit_reservations SET status = \'EXPIRED\'')
      );
    });
  });
});