// Inventory Service - Unified credit inventory management across custody types
// Provides custody-agnostic interface for ownership, reservations, and transfers

import { v4 as uuidv4 } from 'uuid';
import Decimal from 'decimal.js';
import { withTransaction, safeQuery as query } from '../../../db/pool.js';
import { CustodyAdapterFactory } from '../custody';
import { creditLedger } from '../../../services/creditLedger.js';
import { 
  CustodyType, 
  OwnershipPosition, 
  Listing, 
  ListingStatus,
  Currency,
  CreditTransfer,
  CreditTransferOperation,
  CreditTransferOperationType,
  CreditTransferStatus,
  TradeSettlementState,
  validatePositionInvariant,
  getAvailableQuantity
} from '../../domain/types';

// Configure Decimal.js for precise fractional credit arithmetic
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

const D = (val: number | string | Decimal) => new Decimal(val);
const toNum = (d: Decimal) => d.toNumber();
const toStr = (d: Decimal) => d.toFixed(8);

export class InventoryService {
  
  /**
   * Get unified inventory snapshot for a user and asset across all custody types
   */
  async getInventorySnapshot(ownerId: string, assetId: string) {
    const snapshots = [];

    // Check ledger (pooled custody) balance
    const ledgerBalance = await creditLedger.getLedgerBalance(ownerId, parseInt(assetId));
    if (ledgerBalance.balance > 0 || ledgerBalance.total_retired > 0) {
      snapshots.push({
        positionId: `ledger:${ownerId}:${assetId}`,
        ownerId,
        assetId,
        custodyType: 'ledger',
        totalOwned: ledgerBalance.balance,
        available: ledgerBalance.balance - (ledgerBalance.reserved_balance || 0),
        reserved: ledgerBalance.reserved_balance || 0,
        transferPending: 0,
        retired: ledgerBalance.total_retired || 0,
        lastUpdated: new Date()
      });
    }

    // Check ownership_positions (onchain custody)
    const { rows: positions } = await query(
      `SELECT * FROM ownership_positions 
       WHERE owner_id = $1 AND asset_id = $2 AND status = 'active'`,
      [ownerId, assetId]
    );

    for (const pos of positions) {
      const available = getAvailableQuantity({
        positionId: pos.position_id,
        ownerId: pos.owner_id,
        assetId: pos.asset_id,
        custodyType: pos.custody_type,
        ownedQuantity: Number(pos.owned_quantity),
        reservedQuantity: Number(pos.reserved_quantity),
        status: pos.status,
        createdAt: pos.created_at,
        updatedAt: pos.updated_at
      });

      snapshots.push({
        positionId: pos.position_id,
        ownerId: pos.owner_id,
        assetId: pos.asset_id,
        custodyType: pos.custody_type,
        totalOwned: Number(pos.owned_quantity),
        available,
        reserved: Number(pos.reserved_quantity),
        transferPending: 0,
        retired: 0,
        lastUpdated: pos.updated_at
      });
    }

    return snapshots;
  }

  /**
   * Get available quantity for a specific custody type
   */
  async getAvailableQuantity(ownerId: string, assetId: string, custodyType: CustodyType): Promise<number> {
    if (custodyType === 'ledger') {
      const balance = await creditLedger.getLedgerBalance(ownerId, parseInt(assetId));
      return balance.balance - (balance.reserved_balance || 0);
    } else {
      const { rows } = await query(
        `SELECT owned_quantity, reserved_quantity FROM ownership_positions 
         WHERE owner_id = $1 AND asset_id = $2 AND custody_type = $3 AND status = 'active'`,
        [ownerId, assetId, custodyType]
      );
      if (!rows.length) return 0;
      return D(rows[0].owned_quantity).minus(rows[0].reserved_quantity).toNumber();
    }
  }

  /**
   * Reserve credits for a listing or trade
   * Uses FOR UPDATE locking to prevent concurrent overselling
   */
  async reserveCredits(input: {
    ownerId: string;
    assetId: string;
    custodyType: CustodyType;
    quantity: number;
    referenceType: 'listing' | 'trade';
    referenceId: string;
    expiresAt?: Date;
  }): Promise<{ reservationId: string; quantity: number; expiresAt: Date | null }> {
    const { ownerId, assetId, custodyType, quantity, referenceType, referenceId, expiresAt } = input;
    const qty = D(quantity);

    if (qty.lte(0)) {
      throw new Error('Reservation quantity must be positive');
    }

    return withTransaction(async (client) => {
      if (custodyType === 'ledger') {
        // Lock the ledger balance row
        const { rows: balanceRows } = await client.query(
          `SELECT balance, reserved_balance FROM credit_ledger_balances 
           WHERE user_id = $1 AND token_id = $2 FOR UPDATE`,
          [ownerId, parseInt(assetId)]
        );

        const currentBalance = balanceRows.length ? D(balanceRows[0].balance) : D(0);
        const currentReserved = balanceRows.length ? D(balanceRows[0].reserved_balance || 0) : D(0);
        const available = currentBalance.minus(currentReserved);

        if (available.lt(qty)) {
          throw new Error(`Insufficient available credits: ${available.toNumber()} available, ${qty.toNumber()} requested`);
        }

        const newReserved = currentReserved.plus(qty);

        // Update reserved_balance
        await client.query(
          `INSERT INTO credit_ledger_balances (user_id, token_id, balance, reserved_balance)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, token_id)
           DO UPDATE SET reserved_balance = $4, updated_at = NOW()`,
          [ownerId, parseInt(assetId), currentBalance.toNumber(), newReserved.toNumber()]
        );

        // Log reservation entry
        await client.query(
          `INSERT INTO credit_ledger_entries
             (user_id, user_id_hash, token_id, amount_delta, action_type, 
              ref_table, ref_id, note, tx_hash, block_number, chain_status)
           VALUES ($1, $2, $3, 0, 'RESERVE', $4, $5, $6, NULL, NULL, 'pending')`,
          [ownerId, await this.getOrCreateUserIdHash(ownerId), parseInt(assetId), referenceType, referenceId, `Reservation for ${referenceType} ${referenceId}`]
        );

      } else {
        // Lock the ownership position
        const { rows: posRows } = await client.query(
          `SELECT position_id, owned_quantity, reserved_quantity 
           FROM ownership_positions 
           WHERE owner_id = $1 AND asset_id = $2 AND custody_type = $3 AND status = 'active'
           FOR UPDATE`,
          [ownerId, assetId, custodyType]
        );

        if (!posRows.length) {
          throw new Error('No active ownership position found');
        }

        const position = posRows[0];
        const owned = D(position.owned_quantity);
        const reserved = D(position.reserved_quantity);
        const available = owned.minus(reserved);

        if (available.lt(qty)) {
          throw new Error(`Insufficient available credits: ${available.toNumber()} available, ${qty.toNumber()} requested`);
        }

        const newReserved = reserved.plus(qty);

        await client.query(
          `UPDATE ownership_positions 
           SET reserved_quantity = $1, updated_at = NOW()
           WHERE position_id = $2`,
          [newReserved.toNumber(), position.position_id]
        );

        // Log to carbon journal
        await this.logCarbonJournalEntry(client, {
          referenceType: 'RESERVE',
          referenceId: referenceId,
          accountCode: `POS:${ownerId}:${assetId}`,
          debitQuantity: qty.toString(),
          creditQuantity: '0',
          description: `Reservation for ${referenceType} ${referenceId}`
        });
      }

      const reservationId = uuidv4();
      
      // Store reservation record
      await client.query(
        `INSERT INTO credit_reservations 
           (reservation_id, owner_id, asset_id, custody_type, quantity, 
            reference_type, reference_id, expires_at, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active')`,
        [reservationId, ownerId, assetId, custodyType, qty.toNumber(), 
         referenceType, referenceId, expiresAt || null]
      );

      return {
        reservationId,
        quantity: qty.toNumber(),
        expiresAt: expiresAt || null
      };
    });
  }

  /**
   * Release a reservation (on cancellation, expiry, or fulfilment)
   */
  async releaseReservation(input: {
    ownerId: string;
    assetId: string;
    custodyType: CustodyType;
    quantity: number;
    referenceType: 'listing' | 'trade';
    referenceId: string;
  }): Promise<void> {
    const { ownerId, assetId, custodyType, quantity, referenceType, referenceId } = input;
    const qty = D(quantity);

    return withTransaction(async (client) => {
      if (custodyType === 'ledger') {
        const { rows: balanceRows } = await client.query(
          `SELECT reserved_balance FROM credit_ledger_balances 
           WHERE user_id = $1 AND token_id = $2 FOR UPDATE`,
          [ownerId, parseInt(assetId)]
        );

        if (!balanceRows.length) return; // Already released

        const currentReserved = D(balanceRows[0].reserved_balance || 0);
        const newReserved = currentReserved.minus(qty);

        if (newReserved.lt(0)) {
          throw new Error('Cannot release more than reserved');
        }

        await client.query(
          `UPDATE credit_ledger_balances 
           SET reserved_balance = $1, updated_at = NOW()
           WHERE user_id = $2 AND token_id = $3`,
          [newReserved.toNumber(), ownerId, parseInt(assetId)]
        );

        await client.query(
          `INSERT INTO credit_ledger_entries
             (user_id, user_id_hash, token_id, amount_delta, action_type, 
              ref_table, ref_id, note, tx_hash, block_number, chain_status)
           VALUES ($1, $2, $3, 0, 'RELEASE', $4, $5, $6, NULL, NULL, 'pending')`,
          [ownerId, await this.getOrCreateUserIdHash(ownerId), parseInt(assetId), referenceType, referenceId, `Released reservation for ${referenceType} ${referenceId}`]
        );

      } else {
        const { rows: posRows } = await client.query(
          `SELECT position_id, reserved_quantity FROM ownership_positions 
           WHERE owner_id = $1 AND asset_id = $2 AND custody_type = $3 AND status = 'active'
           FOR UPDATE`,
          [ownerId, assetId, custodyType]
        );

        if (!posRows.length) return; // Already released

        const currentReserved = D(posRows[0].reserved_quantity);
        const newReserved = currentReserved.minus(qty);

        if (newReserved.lt(0)) {
          throw new Error('Cannot release more than reserved');
        }

        await client.query(
          `UPDATE ownership_positions 
           SET reserved_quantity = $1, updated_at = NOW()
           WHERE position_id = $2`,
          [newReserved.toNumber(), posRows[0].position_id]
        );

        await this.logCarbonJournalEntry(client, {
          referenceType: 'RELEASE',
          referenceId: referenceId,
          accountCode: `POS:${ownerId}:${assetId}`,
          debitQuantity: qty.toString(),
          creditQuantity: '0',
          description: `Released reservation for ${referenceType} ${referenceId}`
        });
      }

      // Mark reservation as released
      await client.query(
        `UPDATE credit_reservations 
         SET status = 'released', released_at = NOW()
         WHERE owner_id = $1 AND asset_id = $2 AND custody_type = $3 
           AND reference_type = $4 AND reference_id = $5 AND status = 'active'`,
        [ownerId, assetId, custodyType, referenceType, referenceId]
      );
    });
  }

  /**
   * Commit reservation to ownership transfer (on successful settlement)
   * Moves quantity from reserved to transferred
   */
  async commitReservation(input: {
    sellerId: string;
    buyerId: string;
    assetId: string;
    custodyType: CustodyType;
    quantity: number;
    tradeId: string;
    listingId?: string;
  }): Promise<{ transferId: string; sellerDeducted: number; buyerCredited: number; operations: any[] }> {
    const { sellerId, buyerId, assetId, custodyType, quantity, tradeId, listingId } = input;
    const qty = D(quantity);

    return withTransaction(async (client) => {
      const transferId = uuidv4();
      const operations: any[] = [];

      if (custodyType === 'ledger') {
        // 1. Release seller's reservation (decrement reserved_balance)
        await client.query(
          `UPDATE credit_ledger_balances 
           SET reserved_balance = reserved_balance - $1, updated_at = NOW()
           WHERE user_id = $2 AND token_id = $3`,
          [qty.toNumber(), sellerId, parseInt(assetId)]
        );

        // 2. Credit buyer's balance (increment balance)
        await client.query(
          `INSERT INTO credit_ledger_balances (user_id, token_id, balance)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, token_id)
           DO UPDATE SET balance = credit_ledger_balances.balance + $3, updated_at = NOW()`,
          [buyerId, parseInt(assetId), qty.toNumber()]
        );

        // 3. Log seller SELL entry
        const sellerRefHash = await this.computeRefHash(
          await this.getOrCreateUserIdHash(sellerId),
          parseInt(assetId),
          -qty.toNumber(),
          'SELL',
          'trades',
          tradeId
        );
        
        await client.query(
          `INSERT INTO credit_ledger_entries
             (user_id, user_id_hash, token_id, amount_delta, action_type, 
              ref_hash, ref_table, ref_id, note, tx_hash, block_number, chain_status)
           VALUES ($1, $2, $3, $4, 'SELL', $5, 'trades', $6, $7, NULL, NULL, 'pending')`,
          [sellerId, await this.getOrCreateUserIdHash(sellerId), parseInt(assetId), 
           -qty.toNumber(), sellerRefHash, tradeId, `Trade ${tradeId} - seller deduction`]
        );

        // 4. Log buyer BUY entry
        const buyerRefHash = await this.computeRefHash(
          await this.getOrCreateUserIdHash(buyerId),
          parseInt(assetId),
          qty.toNumber(),
          'BUY',
          'trades',
          tradeId
        );
        
        await client.query(
          `INSERT INTO credit_ledger_entries
             (user_id, user_id_hash, token_id, amount_delta, action_type, 
              ref_hash, ref_table, ref_id, note, tx_hash, block_number, chain_status)
           VALUES ($1, $2, $3, $4, 'BUY', $5, 'trades', $6, $7, NULL, NULL, 'pending')`,
          [buyerId, await this.getOrCreateUserIdHash(buyerId), parseInt(assetId), 
           qty.toNumber(), buyerRefHash, tradeId, `Trade ${tradeId} - buyer credit`]
        );

        // On-chain logging (async, non-blocking)
        try {
          await creditLedger.transferLedgerOwnership({
            sellerId,
            buyerId,
            tokenId: parseInt(assetId),
            amount: qty.toNumber(),
            refTable: 'trades',
            refId: tradeId,
            note: `Trade ${tradeId}`
          });
        } catch (e: unknown) {
          console.error(`[InventoryService] On-chain logging failed for trade ${tradeId}:`, e instanceof Error ? e.message : String(e));
          // Don't fail the trade - reconciliation will catch this
        }

      } else {
        // Onchain custody - transfer via ownership_positions and carbon double-entry
        
        // 1. Decrement seller's reserved_quantity
        const { rows: sellerPos } = await client.query(
          `UPDATE ownership_positions 
           SET reserved_quantity = reserved_quantity - $1, updated_at = NOW()
           WHERE owner_id = $1 AND asset_id = $2 AND custody_type = $3 AND status = 'active'
           RETURNING position_id, owned_quantity`,
          [qty.toNumber(), sellerId, assetId, 'onchain']
        );

        if (!sellerPos.length) {
          throw new Error('Seller position not found');
        }

        // 2. Increment buyer's owned_quantity (create position if needed)
        await client.query(
          `INSERT INTO ownership_positions (position_id, owner_id, asset_id, custody_type, owned_quantity, reserved_quantity, status)
           VALUES ($1, $2, $3, 'onchain', $4, 0, 'active')
           ON CONFLICT (owner_id, asset_id, custody_type) WHERE status = 'active'
           DO UPDATE SET owned_quantity = ownership_positions.owned_quantity + $4, updated_at = NOW()`,
          [uuidv4(), buyerId, assetId, qty.toNumber()]
        );

        // 3. Carbon double-entry journal entries
        await this.logCarbonJournalEntry(client, {
          referenceType: 'TRADE',
          referenceId: tradeId,
          accountCode: `POS:${sellerId}:${assetId}`,
          debitQuantity: qty.toString(),
          creditQuantity: '0',
          description: `Trade ${tradeId} - seller deduction`
        });

        await this.logCarbonJournalEntry(client, {
          referenceType: 'TRADE',
          referenceId: tradeId,
          accountCode: `POS:${buyerId}:${assetId}`,
          debitQuantity: '0',
          creditQuantity: qty.toString(),
          description: `Trade ${tradeId} - buyer credit`
        });
      }

      // Create credit_transfer record
      await client.query(
        `INSERT INTO credit_transfers 
           (transfer_id, trade_id, asset_id, quantity, from_custody_type, to_custody_type, status, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$5,'CONFIRMED',$6)`,
        [transferId, tradeId, assetId, qty.toNumber(), 'ledger', tradeId]
      );

      // Create credit_transfer_operations for audit
      await client.query(
        `INSERT INTO credit_transfer_operations 
           (operation_id, transfer_id, type, custody_type, status, created_at)
         VALUES ($1,$2,'LEDGER_SELL','ledger','CONFIRMED',NOW()),
                ($3,$2,'LEDGER_BUY','ledger','CONFIRMED',NOW())`,
        [uuidv4(), transferId, uuidv4()]
      );

      return {
        transferId,
        sellerDeducted: qty.toNumber(),
        buyerCredited: qty.toNumber(),
        operations: []
      };
    });
  }

  /**
   * Get seller's total available inventory across all custody types
   */
  async getSellerInventory(sellerId: string): Promise<{
    assetId: string;
    tokenId: number;
    projectName: string;
    standard: string;
    vintage: number;
    totalOwned: number;
    available: number;
    reserved: number;
    custodyType: CustodyType;
  }[]> {
    // Get ledger inventory
    const ledgerQuery = `
      SELECT clb.token_id as "tokenId", clb.balance as "totalOwned", 
             COALESCE(clb.reserved_balance, 0) as "reserved",
             (clb.balance - COALESCE(clb.reserved_balance, 0)) as "available",
             cb.project_name, cb.standard, cb.vintage,
             'ledger' as "custodyType"
      FROM credit_ledger_balances clb
      JOIN carbon_batches cb ON cb.token_id = clb.token_id
      WHERE clb.user_id = $1 AND clb.balance > 0
    `;

    // Get onchain inventory
    const onchainQuery = `
      SELECT op.asset_id as "tokenId", op.owned_quantity as "totalOwned",
             op.reserved_quantity as "reserved",
             (op.owned_quantity - op.reserved_quantity) as "available",
             cb.project_name, cb.standard, cb.vintage,
             'onchain' as "custodyType"
      FROM ownership_positions op
      JOIN carbon_batches cb ON cb.token_id = op.asset_id
      WHERE op.owner_id = $1 AND op.status = 'active' AND op.owned_quantity > 0
    `;

    const [ledgerRes, onchainRes] = await Promise.all([
      query(ledgerQuery, [sellerId]),
      query(onchainQuery, [sellerId])
    ]);

    return [
      ...ledgerRes.rows.map(r => ({
        assetId: r.tokenId.toString(),
        tokenId: r.tokenId,
        projectName: r.project_name,
        standard: r.standard,
        vintage: r.vintage,
        totalOwned: r.totalOwned,
        available: r.available,
        reserved: r.reserved,
        custodyType: 'ledger' as CustodyType
      })),
      ...onchainRes.rows.map(r => ({
        assetId: r.tokenId.toString(),
        tokenId: r.tokenId,
        projectName: r.project_name,
        standard: r.standard,
        vintage: r.vintage,
        totalOwned: r.totalOwned,
        available: r.available,
        reserved: r.reserved,
        custodyType: 'onchain' as CustodyType
      }))
    ];
  }

  // ==================== PRIVATE HELPERS ====================

  private async getOrCreateUserIdHash(userId: string): Promise<string> {
    const { rows } = await query('SELECT user_id_hash FROM users WHERE id = $1', [userId]);
    if (rows[0]?.user_id_hash) return rows[0].user_id_hash;
    const { ethers } = await import('ethers');
    const hash = ethers.keccak256(ethers.toUtf8Bytes(userId));
    await query('UPDATE users SET user_id_hash = $1 WHERE id = $2', [hash, userId]);
    return hash;
  }

  private async computeRefHash(
    userIdHash: string, 
    tokenId: number, 
    amountDelta: number, 
    actionType: string, 
    refTable: string, 
    refId: string
  ): Promise<string> {
    const { ethers } = await import('ethers');
    return ethers.keccak256(ethers.toUtf8Bytes(
      `${userIdHash}:${tokenId}:${amountDelta}:${actionType}:${refTable || ''}:${refId || ''}`
    ));
  }

  private async logCarbonJournalEntry(client: any, input: {
    referenceType: string;
    referenceId: string;
    accountCode: string;
    debitQuantity: string;
    creditQuantity: string;
    description: string;
  }): Promise<void> {
    // Find or create carbon account
    let { rows: accounts } = await client.query(
      `SELECT account_id FROM carbon_accounts WHERE account_code = $1`,
      [input.accountCode]
    );

    let accountId: string;
    if (accounts.length) {
      accountId = accounts[0].account_id;
    } else {
      const { rows: newAcc } = await client.query(
        `INSERT INTO carbon_accounts (account_code, account_type, owner_id, custody_type, is_active)
         VALUES ($1, 'OWNER_POSITION', 
           (SELECT owner_id FROM carbon_accounts WHERE account_code LIKE $2 LIMIT 1),
           'ledger', true)
         RETURNING account_id`,
        [input.accountCode, input.accountCode.replace('POS:', 'POS:%')]
      );
      accountId = newAcc[0].account_id;
    }

    // Create journal entry
    const { rows: entry } = await client.query(
      `INSERT INTO carbon_journal_entries (entry_id, entry_date, reference_type, reference_id, description, created_by)
       VALUES ($1, NOW(), $2, $3, $4, $4)
       RETURNING entry_id`,
      [uuidv4(), input.referenceType, input.referenceId, input.description]
    );

    const entryId = entry[0].entry_id;

    // Debit line
    if (D(input.debitQuantity).gt(0)) {
      await client.query(
        `INSERT INTO carbon_journal_lines (entry_id, account_id, debit_quantity, description, line_number)
         VALUES ($1, $2, $3, $4, 1)`,
        [entryId, accountId, input.debitQuantity, input.description]
      );
    }

    // Credit line
    if (D(input.creditQuantity).gt(0)) {
      await client.query(
        `INSERT INTO carbon_journal_lines (entry_id, account_id, credit_quantity, description, line_number)
         VALUES ($1, $2, $3, $4, 2)`,
        [entryId, accountId, input.creditQuantity, input.description]
      );
    }
  }

  /**
   * Expire old reservations and release credits back to available balance
   * Finds all active reservations where expires_at <= NOW() and releases them
   * @returns Number of reservations expired
   */
  async expireReservations(): Promise<number> {
    const { rows: expired } = await query(
      `SELECT cr.*, 
              CASE 
                WHEN cr.custody_type = 'ledger' THEN 'ledger'
                ELSE 'onchain'
              END as custody_type_resolved
       FROM credit_reservations cr
       WHERE cr.status = 'active' 
         AND cr.expires_at IS NOT NULL 
         AND cr.expires_at <= NOW()`
    );

    if (expired.length === 0) {
      return 0;
    }

    let processed = 0;
    for (const res of expired) {
      try {
        await withTransaction(async (client) => {
          const ownerId = res.owner_id;
          const assetId = res.asset_id;
          const custodyType = res.custody_type;
          const qty = D(res.quantity);
          const referenceType = res.reference_type;
          const referenceId = res.reference_id;
          const reservationId = res.reservation_id;

          if (custodyType === 'ledger') {
            // Release ledger reservation: decrement reserved_balance
            await client.query(
              `UPDATE credit_ledger_balances 
               SET reserved_balance = GREATEST(reserved_balance - $1, 0), updated_at = NOW()
               WHERE user_id = $1 AND token_id = $2`,
              [qty.toNumber(), ownerId, parseInt(assetId)]
            );
          } else {
            // Release onchain reservation: decrement reserved_quantity in ownership_positions
            await client.query(
              `UPDATE ownership_positions 
               SET reserved_quantity = GREATEST(reserved_quantity - $1, 0), updated_at = NOW()
               WHERE owner_id = $1 AND asset_id = $2 AND custody_type = 'onchain' AND status = 'active'`,
              [qty.toNumber(), ownerId, assetId]
            );
          }

          // Mark reservation as released
          await client.query(
            `UPDATE credit_reservations 
             SET status = 'released', released_at = NOW()
             WHERE reservation_id = $1`,
            [reservationId]
          );

          // Log journal entry
          await this.logCarbonJournalEntry(client, {
            referenceType: 'RELEASE',
            referenceId: referenceId,
            accountCode: `POS:${ownerId}:${assetId}`,
            debitQuantity: qty.toString(),
            creditQuantity: '0',
            description: `Released expired ${referenceType} reservation ${reservationId}`
          });

          // Handle reference-specific cleanup
          if (referenceType === 'listing') {
            // Mark listing as EXPIRED
            await client.query(
              `UPDATE marketplace_listings 
               SET state = 'EXPIRED', updated_at = NOW()
               WHERE listing_id = $1 AND state = 'ACTIVE'`,
              [referenceId]
            );
            
            // Notify seller
            const { rows: listingRows } = await client.query(
              `SELECT seller_id FROM marketplace_listings WHERE listing_id = $1`,
              [referenceId]
            );
            if (listingRows.length) {
              await this.createExpiryNotification(client, listingRows[0].seller_id, referenceId, qty.toNumber());
            }
          } else if (referenceType === 'trade') {
            // For trade reservations, they should be handled by settlement flow
            // Just log - don't auto-expire trade reservations
            await this.logCarbonJournalEntry(client, {
              referenceType: 'EXPIRED_TRADE_RESERVATION',
              referenceId: referenceId,
              accountCode: `POS:${ownerId}:${assetId}`,
              debitQuantity: '0',
              creditQuantity: '0',
              description: `Trade reservation ${reservationId} expired - manual review needed`
            });
          }
        });
        processed++;
      } catch (err) {
        console.error(`[InventoryService] Failed to expire reservation ${res.reservation_id}:`, err);
      }
    }

    return processed;
  }

  private async createExpiryNotification(client: any, userId: string, listingId: string, creditsReturned: number) {
    try {
      await client.query(
        `INSERT INTO notifications (user_id, type, title, message, link, metadata)
         VALUES ($1, 'LISTING_EXPIRED', 'Listing Expired', 
                 $2, $3, $4)`,
        [
          userId,
          `Your listing has expired and ${creditsReturned} credits have been returned to your portfolio.`,
          '/portfolio',
          JSON.stringify({ listingId, creditsReturned })
        ]
      );
    } catch (e) {
      console.warn('[InventoryService] Failed to create expiry notification:', e);
    }
  }

  // Helper method for cron to check inventory health
  async checkInventoryHealth(): Promise<{
    expiredReservations: number;
    activeReservations: number;
    totalReserved: number;
  }> {
    const { rows } = await query(
      `SELECT 
         COUNT(*) FILTER (WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= NOW()) as expired,
         COUNT(*) FILTER (WHERE status = 'active') as active,
         COALESCE(SUM(quantity) FILTER (WHERE status = 'active'), 0) as total_reserved
       FROM credit_reservations`
    );
    return {
      expiredReservations: parseInt(rows[0].expired),
      activeReservations: parseInt(rows[0].active),
      totalReserved: parseInt(rows[0].total_reserved)
    };
  }

}

export const inventoryService = new InventoryService();
export default inventoryService;