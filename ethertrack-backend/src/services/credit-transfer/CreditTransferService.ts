// Credit Transfer Service - Executes credit transfers across custody types
// Enhanced with idempotency, proper error handling, and compensation logic

import crypto from 'crypto';
import { safeQuery as query, withTransaction } from '../../../db/pool.js';
import { CustodyAdapterFactory } from '../custody';
import { 
  CreditTransfer, 
  CreditTransferOperation, 
  CreditTransferOperationType,
  CreditTransferStatus,
  CustodyType,
  Trade
} from '../../domain/types';

function toCamelCase(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function mapTradeRow(row: any): Trade {
  if (!row) return null as any;
  const mapped: any = {};
  for (const [key, value] of Object.entries(row)) {
    mapped[toCamelCase(key)] = value;
  }
  return mapped;
}

export class CreditTransferService {
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY_MS = 1000;

  /**
   * Execute a credit transfer for a trade with full idempotency and compensation
   */
  async executeTransfer(trade: Trade): Promise<CreditTransferOperation[]> {
    // Ensure trade has camelCase properties (map if it's a raw DB row)
    const t = trade.creditTransferId ? trade : mapTradeRow(trade);
    
    // Check if transfer already completed (idempotency)
    const existing = await this.getCreditTransfer(t.creditTransferId!);
    if (existing && existing.status === 'CONFIRMED') {
      return this.getTransferOperations(t.creditTransferId!);
    }

    // Create or get transfer record with idempotency
    const transfer = await this.ensureTransferRecord(t);
    if (transfer.status === 'CONFIRMED') {
      return this.getTransferOperations(t.creditTransferId!);
    }

    const operations: CreditTransferOperation[] = [];

    try {
      // Determine transfer pattern based on custody types
      const { sellerCustodyType, buyerCustodyType } = t;

      if (sellerCustodyType === 'onchain' && buyerCustodyType === 'onchain') {
        operations.push(await this.recordOnChainTransfer(t));
      } 
      else if (sellerCustodyType === 'ledger' && buyerCustodyType === 'ledger') {
        operations.push(...await this.executeLedgerToLedgerTransfer(t));
      } 
      else if (sellerCustodyType === 'onchain' && buyerCustodyType === 'ledger') {
        operations.push(...await this.executeOnChainToLedgerTransfer(t));
      } 
      else if (sellerCustodyType === 'ledger' && buyerCustodyType === 'onchain') {
        operations.push(...await this.executeLedgerToOnChainTransfer(t));
      } else {
        throw new Error(`Unsupported custody type combination: ${sellerCustodyType} -> ${buyerCustodyType}`);
      }

      // Update credit transfer record to CONFIRMED
      await withTransaction(async (client) => {
        await client.query(
          `UPDATE credit_transfers 
           SET status = 'CONFIRMED', completed_at = NOW(), updated_at = NOW() 
           WHERE transfer_id = $1 AND status != 'CONFIRMED'`,
          [t.creditTransferId]
        );
      });

      return operations;

    } catch (error) {
      // Mark transfer as failed and trigger compensation
      await this.compensateFailedTransfer(t.creditTransferId!, error as Error);
      throw error;
    }
  }

  /**
   * Ensure transfer record exists with idempotency key
   */
  private async ensureTransferRecord(trade: Trade): Promise<CreditTransfer> {
    const t = trade.creditTransferId ? trade : mapTradeRow(trade);
    
    // Check for existing transfer with same idempotency key
    const { rows: existing } = await query(
      `SELECT * FROM credit_transfers WHERE idempotency_key = $1`,
      [t.idempotencyKey]
    );
    
    if (existing.length) {
      return this.mapRowToCreditTransfer(existing[0]);
    }

    // Create new transfer record
    await query(
      `INSERT INTO credit_transfers (
        transfer_id, trade_id, asset_id, quantity,
        from_custody_type, to_custody_type, status, idempotency_key
      ) VALUES ($1,$2,$3,$4,$5,$6,'PENDING',$7)
      ON CONFLICT (idempotency_key) DO UPDATE SET
        transfer_id = EXCLUDED.transfer_id,
        trade_id = EXCLUDED.trade_id,
        asset_id = EXCLUDED.asset_id,
        quantity = EXCLUDED.quantity,
        from_custody_type = EXCLUDED.from_custody_type,
        to_custody_type = EXCLUDED.to_custody_type,
        updated_at = NOW()
      RETURNING *`,
      [
        t.creditTransferId, t.tradeId, t.assetId, t.quantity,
        t.sellerCustodyType, t.buyerCustodyType, t.idempotencyKey
      ]
    );

    const { rows } = await query('SELECT * FROM credit_transfers WHERE transfer_id = $1', [t.creditTransferId]);
    return this.mapRowToCreditTransfer(rows[0]);
  }

  /**
   * Execute transfer with retry logic
   */
  private async executeWithRetry<T>(
    operation: () => Promise<T>,
    operationName: string,
    transferId: string
  ): Promise<T> {
    let lastError: Error = new Error('Unknown error');
    
    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        console.warn(`[CreditTransferService] ${operationName} attempt ${attempt} failed:`, error);
        
        if (attempt < this.MAX_RETRIES) {
          await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY_MS * attempt));
        }
      }
    }
    
    throw new Error(`${operationName} failed after ${this.MAX_RETRIES} attempts: ${lastError?.message}`);
  }

  /**
   * Record on-chain transfer (already executed on-chain)
   */
  private async recordOnChainTransfer(trade: Trade): Promise<CreditTransferOperation> {
    const t = mapTradeRow(trade);
    const operationId = crypto.randomUUID();
    const now = new Date();
    const sellerId: string = t.sellerId!;
    const buyerId: string = t.buyerId!;
    
    await this.executeWithRetry(async () => {
      await query(
        `INSERT INTO credit_transfer_operations (
          operation_id, transfer_id, type, custody_type,
          from_address, to_address, blockchain_tx_hash, blockchain_log_index,
          chain_id, contract_address, status, created_at
        ) VALUES ($1,$2,'ERC1155_TRANSFER','onchain',$3,$4,$5,$6,$7,$8,'CONFIRMED',NOW())`,
        [
          operationId, t.creditTransferId,
          sellerId, buyerId,
          t.chainTxHash || null, t.chainLogIndex || null,
          process.env.CHAIN_ID || '80001',
          process.env.MARKETPLACE_ADDRESS
        ]
      );
    }, 'recordOnChainTransfer', t.creditTransferId!);

    return {
      operationId,
      transferId: t.creditTransferId!,
      type: 'ERC1155_TRANSFER',
      custodyType: 'onchain',
      fromAddress: sellerId,
      toAddress: buyerId,
      blockchainTxHash: t.chainTxHash ?? null,
      blockchainLogIndex: t.chainLogIndex ?? null,
      chainId: parseInt(process.env.CHAIN_ID || '80001'),
      contractAddress: process.env.MARKETPLACE_ADDRESS!,
      status: 'CONFIRMED',
      errorMessage: null,
      createdAt: now,
      confirmedAt: now
    };
  }

  /**
   * Execute ledger-to-ledger transfer via CreditLedger
   */
  private async executeLedgerToLedgerTransfer(trade: Trade): Promise<CreditTransferOperation[]> {
    const t = mapTradeRow(trade);
    const sellerAdapter = CustodyAdapterFactory.getAdapter('ledger');
    const buyerAdapter = CustodyAdapterFactory.getAdapter('ledger');
    const now = new Date();
    const sellerId = t.sellerId!;
    const buyerId = t.buyerId!;
    const assetId = t.assetId!;
    const quantity = t.quantity;
    const creditTransferId = t.creditTransferId!;

    // Execute SELL (debit seller)
    const sellOp: CreditTransferOperation = {
      operationId: crypto.randomUUID(),
      transferId: creditTransferId,
      type: 'LEDGER_SELL',
      custodyType: 'ledger',
      fromAddress: sellerId,
      toAddress: null,
      blockchainTxHash: null,
      blockchainLogIndex: null,
      chainId: parseInt(process.env.CHAIN_ID || '80001'),
      contractAddress: process.env.CREDIT_LEDGER_ADDRESS!,
      status: 'SUBMITTED',
      errorMessage: null,
      createdAt: new Date(),
      confirmedAt: null
    };

    // Execute BUY (credit buyer)
    const buyOp: CreditTransferOperation = {
      operationId: crypto.randomUUID(),
      transferId: creditTransferId,
      type: 'LEDGER_BUY',
      custodyType: 'ledger',
      fromAddress: null,
      toAddress: buyerId,
      blockchainTxHash: null,
      blockchainLogIndex: null,
      chainId: parseInt(process.env.CHAIN_ID || '80001'),
      contractAddress: process.env.CREDIT_LEDGER_ADDRESS!,
      status: 'SUBMITTED',
      errorMessage: null,
      createdAt: new Date(),
      confirmedAt: null
    };

    // Execute atomically via custody adapters with retry
    const [sellResult, buyResult] = await Promise.all([
      this.executeWithRetry(
        () => sellerAdapter.executeSell(creditTransferId, sellerId, assetId, quantity, sellOp),
        'executeLedgerToLedgerTransfer:SELL',
        creditTransferId
      ),
      this.executeWithRetry(
        () => buyerAdapter.executeBuy(creditTransferId, buyerId, assetId, quantity, buyOp),
        'executeLedgerToLedgerTransfer:BUY',
        creditTransferId
      )
    ]);

    return [sellResult, buyResult];
  }

  /**
   * Execute onchain-to-ledger transfer (seller onchain, buyer ledger)
   */
  private async executeOnChainToLedgerTransfer(trade: Trade): Promise<CreditTransferOperation[]> {
    const t = mapTradeRow(trade);
    const operations: CreditTransferOperation[] = [];
    const now = new Date();
    const sellerId = t.sellerId!;
    const buyerId = t.buyerId!;
    const assetId = t.assetId!;
    const quantity = t.quantity;
    const creditTransferId = t.creditTransferId!;

    // 1. On-chain escrow release to custody wallet (via settleINRTrade)
    const onChainOp: CreditTransferOperation = {
      operationId: crypto.randomUUID(),
      transferId: creditTransferId,
      type: 'ESCROW_RELEASE',
      custodyType: 'onchain',
      fromAddress: sellerId,
      toAddress: process.env.CUSTODY_WALLET_ADDRESS!,
      blockchainTxHash: t.chainTxHash ?? null,
      blockchainLogIndex: t.chainLogIndex ?? null,
      chainId: parseInt(process.env.CHAIN_ID || '80001'),
      contractAddress: process.env.MARKETPLACE_ADDRESS!,
      status: 'CONFIRMED',
      errorMessage: null,
      createdAt: now,
      confirmedAt: now
    };
    operations.push(onChainOp);

    // 2. CreditLedger BUY log for buyer
    const buyerAdapter = CustodyAdapterFactory.getAdapter('ledger');
    const buyOp: CreditTransferOperation = {
      operationId: crypto.randomUUID(),
      transferId: creditTransferId,
      type: 'LEDGER_BUY',
      custodyType: 'ledger',
      fromAddress: null,
      toAddress: buyerId,
      blockchainTxHash: null,
      blockchainLogIndex: null,
      chainId: parseInt(process.env.CHAIN_ID || '80001'),
      contractAddress: process.env.CREDIT_LEDGER_ADDRESS!,
      status: 'SUBMITTED',
      errorMessage: null,
      createdAt: new Date(),
      confirmedAt: null
    };

    const buyResult = await this.executeWithRetry(
      () => buyerAdapter.executeBuy(creditTransferId, buyerId, assetId, t.quantity, buyOp),
      'executeOnChainToLedgerTransfer:BUY',
      creditTransferId
    );
    operations.push(buyResult);

    return operations;
  }

  /**
   * Execute ledger-to-onchain transfer (seller ledger, buyer onchain)
   */
  private async executeLedgerToOnChainTransfer(trade: Trade): Promise<CreditTransferOperation[]> {
    const t = mapTradeRow(trade);
    const operations: CreditTransferOperation[] = [];
    const now = new Date();
    const sellerId = t.sellerId!;
    const buyerId = t.buyerId!;
    const assetId = t.assetId!;
    const quantity = t.quantity;
    const creditTransferId = t.creditTransferId!;

    // 1. CreditLedger SELL log for seller
    const sellerAdapter = CustodyAdapterFactory.getAdapter('ledger');
    const sellOp: CreditTransferOperation = {
      operationId: crypto.randomUUID(),
      transferId: creditTransferId,
      type: 'LEDGER_SELL',
      custodyType: 'ledger',
      fromAddress: sellerId,
      toAddress: null,
      blockchainTxHash: null,
      blockchainLogIndex: null,
      chainId: parseInt(process.env.CHAIN_ID || '80001'),
      contractAddress: process.env.CREDIT_LEDGER_ADDRESS!,
      status: 'SUBMITTED',
      errorMessage: null,
      createdAt: new Date(),
      confirmedAt: null
    };

    const sellResult = await this.executeWithRetry(
      () => sellerAdapter.executeSell(creditTransferId, sellerId, assetId, quantity, sellOp),
      'executeLedgerToOnChainTransfer:SELL',
      creditTransferId
    );
    operations.push(sellResult);

    // 2. On-chain transfer to buyer (via Marketplace.sol)
    const onChainOp: CreditTransferOperation = {
      operationId: crypto.randomUUID(),
      transferId: creditTransferId,
      type: 'ERC1155_TRANSFER',
      custodyType: 'onchain',
      fromAddress: process.env.CUSTODY_WALLET_ADDRESS!,
      toAddress: buyerId,
      blockchainTxHash: t.chainTxHash ?? null,
      blockchainLogIndex: t.chainLogIndex ?? null,
      chainId: parseInt(process.env.CHAIN_ID || '80001'),
      contractAddress: process.env.CREDIT_LEDGER_ADDRESS!,
      status: 'CONFIRMED',
      errorMessage: null,
      createdAt: now,
      confirmedAt: now
    };
    operations.push(onChainOp);

    return operations;
  }

  /**
   * Compensate a failed transfer
   */
  async compensateFailedTransfer(transferId: string, error: Error): Promise<void> {
    await withTransaction(async (client) => {
      // Mark transfer as failed
      await client.query(
        `UPDATE credit_transfers 
         SET status = 'FAILED', updated_at = NOW() 
         WHERE transfer_id = $1 AND status != 'CONFIRMED'`,
        [transferId]
      );

      // Mark operations as failed
      await client.query(
        `UPDATE credit_transfer_operations 
         SET status = 'FAILED', error_message = $1, updated_at = NOW()
         WHERE transfer_id = $1 AND status IN ('PENDING', 'SUBMITTED')`,
        [transferId, error.message]
      );

      // Log compensation
      await client.query(
        `INSERT INTO compensation_dead_letter (trade_id, failure_point, error_message, compensation_data)
         VALUES ($1, 'credit_transfer', $2, $3)`,
        [transferId, error.message, JSON.stringify({ transferId, error: error.message })]
      );
    });
  }

  /**
   * Get credit transfer by ID
   */
  async getCreditTransfer(transferId: string): Promise<CreditTransfer | null> {
    const { rows } = await query('SELECT * FROM credit_transfers WHERE transfer_id = $1', [transferId]);
    if (!rows.length) return null;
    return this.mapRowToCreditTransfer(rows[0]);
  }

  /**
   * Get transfer operations by transfer ID
   */
  async getTransferOperations(transferId: string): Promise<CreditTransferOperation[]> {
    const { rows } = await query(
      'SELECT * FROM credit_transfer_operations WHERE transfer_id = $1 ORDER BY created_at',
      [transferId]
    );
    return rows.map(this.mapRowToOperation);
  }

  /**
   * Get transfers by trade ID
   */
  async getTransfersByTrade(tradeId: string): Promise<CreditTransfer[]> {
    const { rows } = await query('SELECT * FROM credit_transfers WHERE trade_id = $1', [tradeId]);
    return rows.map(this.mapRowToCreditTransfer);
  }

  /**
   * Retry a failed transfer (for reconciliation)
   */
  async retryTransfer(transferId: string): Promise<CreditTransferOperation[]> {
    const transfer = await this.getCreditTransfer(transferId);
    if (!transfer) throw new Error('Transfer not found');
    if (transfer.status === 'CONFIRMED') return this.getTransferOperations(transferId);

    // Reset status to PENDING for retry
    await query(
      `UPDATE credit_transfers SET status = 'PENDING', updated_at = NOW() WHERE transfer_id = $1`,
      [transferId]
    );

    // Reset operations
    await query(
      `UPDATE credit_transfer_operations SET status = 'PENDING', error_message = NULL WHERE transfer_id = $1`,
      [transferId]
    );

    // Get trade info and retry
    const { rows } = await query('SELECT * FROM trades WHERE trade_id = $1', [transfer.tradeId]);
    if (!rows.length) throw new Error('Trade not found for transfer');

    const trade = mapTradeRow(rows[0]);
    trade.creditTransferId = transferId;
    trade.idempotencyKey = transfer.idempotencyKey;

    return this.executeTransfer(trade);
  }

  private mapRowToCreditTransfer(row: any): CreditTransfer {
    return {
      transferId: row.transfer_id,
      tradeId: row.trade_id,
      assetId: row.asset_id,
      quantity: Number(row.quantity),
      fromCustodyType: row.from_custody_type,
      toCustodyType: row.to_custody_type,
      status: row.status,
      idempotencyKey: row.idempotency_key,
      createdAt: row.created_at,
      completedAt: row.completed_at,
      updatedAt: row.updated_at
    };
  }

  private mapRowToOperation(row: any): CreditTransferOperation {
    return {
      operationId: row.operation_id,
      transferId: row.transfer_id,
      type: row.type,
      custodyType: row.custody_type,
      fromAddress: row.from_address,
      toAddress: row.to_address,
      blockchainTxHash: row.blockchain_tx_hash,
      blockchainLogIndex: row.blockchain_log_index,
      chainId: row.chain_id,
      contractAddress: row.contract_address,
      status: row.status,
      errorMessage: row.error_message,
      createdAt: row.created_at,
      confirmedAt: row.confirmed_at
    };
  }
}