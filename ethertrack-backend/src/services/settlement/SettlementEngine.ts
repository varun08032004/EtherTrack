// Settlement Engine - Core orchestrator for the trade settlement state machine
// FIXED: Works with current schema (ledger_listings, credit_ledger_balances, carbon_batches)

import { v4 as uuidv4 } from 'uuid';
import Decimal from 'decimal.js';
import { withTransaction, safeQuery as query } from '../../../db/pool.js';
import { CustodyAdapterFactory } from '../custody';
import { PaymentService } from '../payment/PaymentService';
import { CreditTransferService } from '../credit-transfer/CreditTransferService';
import { inventoryService } from '../inventory/InventoryService.js';
import { 
  Trade, 
  Payment, 
  PaymentAttempt,
  CreditTransfer, 
  CreditTransferOperation,
  Fee, 
  PlatformFee, 
  SettlementOperation,
  WalletTransaction,
  TradeSettlementState,
  PaymentStatus,
  PaymentMode,
  PaymentProvider,
  CreditTransferStatus,
  CreditTransferOperationType,
  SettlementOperationType,
  SettlementOperationContext,
  SettlementOperationStatus,
  FeeType,
  TaxType,
  Quote,
  TaxCalculator,
  defaultTaxCalculator,
  TaxContext,
  TaxBreakdown
} from '../../domain/types';

// Configure Decimal.js for financial precision
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

// Helper to convert to Decimal safely
const D = (val: number | string | Decimal) => new Decimal(val);

// Helper to convert Decimal to number safely (for DB)
const toNum = (d: Decimal) => d.toNumber();

// Helper to convert Decimal to string (for DB numeric)
const toStr = (d: Decimal) => d.toFixed(2);

export class SettlementEngine {
  private taxCalculator: TaxCalculator;
  private paymentService: PaymentService;
  private creditTransferService: CreditTransferService;

  constructor(taxCalculator: TaxCalculator = defaultTaxCalculator, paymentService?: PaymentService, creditTransferService?: CreditTransferService) {
    this.taxCalculator = taxCalculator;
    this.paymentService = paymentService || new PaymentService();
    this.creditTransferService = creditTransferService || new CreditTransferService();
  }

  // ============================================================
  // QUOTE GENERATION (Pre-trade validation)
  // ============================================================

  async generateQuote(
    listingId: string, 
    quantity: number, 
    buyerId: string, 
    paymentMode: PaymentMode
  ): Promise<Quote> {
    const qty = D(quantity);
    
    const { rows } = await withTransaction(async (client) => {
      const result = await client.query(
        `SELECT 
           ll.id, ll.token_id, ll.price_per_credit_inr, ll.amount_remaining,
           ll.batch_id, ll.seller_id,
           cb.project_name, cb.token_id as batch_token_id,
           u.wallet_address as buyer_wallet
         FROM ledger_listings ll
         LEFT JOIN carbon_batches cb ON cb.id = ll.batch_id
         JOIN users u ON u.id = $1
         WHERE ll.id = $2 AND ll.active = TRUE 
           AND (ll.expires_at IS NULL OR ll.expires_at > NOW())
         FOR SHARE`,
        [buyerId, listingId]
      );
      return result;
    });

    if (!rows.length) {
      throw new Error('Listing not found, inactive, or expired');
    }

    const listing = rows[0];
    const pricePerUnit = D(listing.price_per_credit_inr);
    const remainingQty = D(listing.amount_remaining);

    if (remainingQty.lt(qty)) {
      throw new Error(`Only ${remainingQty.toNumber()} credits available`);
    }

    if (listing.seller_id === buyerId) {
      throw new Error('Cannot buy your own listing');
    }

    // Get buyer's available balance from credit_ledger_balances
    const { rows: balanceRows } = await query(
      `SELECT balance FROM credit_ledger_balances 
       WHERE user_id = $1 AND token_id = $2`,
      [buyerId, listing.token_id]
    );
    const buyerBalance = balanceRows.length ? D(balanceRows[0].balance) : D(0);
    
    // For INR wallet, check buyer's INR balance
    if (paymentMode === 'inr_wallet') {
      console.log('[SettlementEngine] Checking INR balance for buyerId:', buyerId);
      const { rows: inrRows } = await query('SELECT inr_balance FROM users WHERE id = $1', [buyerId]);
      console.log('[SettlementEngine] INR query result:', inrRows);
      const inrBalance = inrRows.length ? D(inrRows[0].inr_balance) : D(0);
      console.log('[SettlementEngine] inrBalance:', inrBalance.toString());
      const subtotal = pricePerUnit.mul(qty);
      // Estimate fees (will be calculated precisely later)
      const estFeeBps = 100; // default fallback
      const estFee = subtotal.mul(estFeeBps).div(10000);
      const estTotal = subtotal.plus(estFee).mul(1.09); // +GST
      console.log('[SettlementEngine] estTotal:', estTotal.toString(), 'inrBalance:', inrBalance.toString(), 'lt:', inrBalance.lt(estTotal));
      if (inrBalance.lt(estTotal)) {
        throw new Error(`Insufficient INR balance. Est. required: ${estTotal.toFixed(2)}, Available: ${inrBalance.toFixed(2)}`);
      }
    }

    const executionPrice = pricePerUnit;
    const currency: 'INR' = 'INR'; // All ledger trades are INR
    const buyerGross = executionPrice.mul(qty);
    const sellerGross = buyerGross;

    // Calculate fees using dynamic pricing (will be refined in trade creation)
    const buyerFeeBps = 100; // fallback, will use dynamic in trade creation
    const sellerFeeBps = 100;
    const buyerFee = buyerGross.mul(buyerFeeBps).div(10000);
    const sellerFee = sellerGross.mul(sellerFeeBps).div(10000);

    // Tax calculation
    const taxContext: TaxContext = {
      buyerGstin: null,
      sellerGstin: null,
      platformGstin: process.env.PLATFORM_GSTIN || '27AAAAA0000A1Z5',
      placeOfSupply: '27',
      transactionType: 'B2B'
    };

    const buyerTaxBreakdown = this.taxCalculator.calculate(buyerFee.toNumber(), 'BUYER', taxContext);
    const sellerTaxBreakdown = this.taxCalculator.calculate(sellerFee.toNumber(), 'SELLER', taxContext);

    const buyerTax = D(buyerTaxBreakdown.totalTax);
    const sellerTax = D(sellerTaxBreakdown.totalTax);

    const buyerTotalDebit = buyerGross.plus(buyerFee).plus(buyerTax);
    const sellerNetCredit = sellerGross.minus(sellerFee).minus(sellerTax);
    const platformRevenue = buyerFee.plus(sellerFee);
    const platformTaxLiability = buyerTax.plus(sellerTax);

    const quoteId = uuidv4();
    const idempotencyKey = `quote:${quoteId}:${Date.now()}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    return {
      quoteId,
      listingId,
      quantity: qty.toNumber(),
      executionPrice: executionPrice.toNumber(),
      currency,
      buyerGross: buyerGross.toNumber(),
      buyerFee: buyerFee.toNumber(),
      buyerTax: buyerTax.toNumber(),
      buyerTotalDebit: buyerTotalDebit.toNumber(),
      sellerGross: sellerGross.toNumber(),
      sellerFee: sellerFee.toNumber(),
      sellerTax: sellerTax.toNumber(),
      sellerNetCredit: sellerNetCredit.toNumber(),
      platformRevenue: platformRevenue.toNumber(),
      platformTaxLiability: platformTaxLiability.toNumber(),
      expiresAt,
      idempotencyKey
    };
  }

  // ============================================================
  // TRADE CREATION & STATE MACHINE
  // ============================================================

  async createTradeFromQuote(
    quote: Quote, 
    buyerId: string, 
    idempotencyKey: string,
    paymentDetails?: { razorpayOrderId?: string; ethTxHash?: string }
  ): Promise<Trade> {
    // Validate quote not expired
    if (new Date() > quote.expiresAt) {
      throw new Error('Quote expired');
    }

    // Validate idempotency key matches quote
    if (idempotencyKey !== quote.idempotencyKey) {
      throw new Error('Invalid idempotency key for quote');
    }

    // Check for existing trade with same idempotency key
    const { rows: existing } = await query(
      'SELECT id FROM trades WHERE idempotency_key = $1',
      [idempotencyKey]
    );
    if (existing.length) {
      const { rows: trade } = await query(
        'SELECT * FROM trades WHERE id = $1',
        [existing[0].id]
      );
      return this.mapRowToTrade(trade[0]);
    }

    // Get listing details
    const { rows: listing } = await query(
      `SELECT ll.*, cb.id as batch_id, cb.token_id, cb.project_name, ll.seller_id
       FROM ledger_listings ll
       LEFT JOIN carbon_batches cb ON cb.id = ll.batch_id
       WHERE ll.id = $1`,
      [quote.listingId]
    );

    if (!listing.length) {
      throw new Error('Listing not found');
    }

    const listingData = listing[0];

    // Verify listing still valid
    const { rows: currentListing } = await query(
      `SELECT * FROM ledger_listings WHERE id = $1 AND active = TRUE`,
      [quote.listingId]
    );
    if (!currentListing.length) {
      throw new Error('Listing no longer active');
    }

    // Verify price hasn't changed since quote
    const currentPrice = D(currentListing[0].price_per_credit_inr);
    const quotePrice = D(quote.executionPrice);
    if (currentPrice.minus(quotePrice).abs().gt(0.01)) {
      throw new Error('Price mismatch — listing price has changed since quote');
    }

    // Verify sufficient remaining quantity
    if (D(currentListing[0].amount_remaining).lt(quote.quantity)) {
      throw new Error('Insufficient quantity — listing has less remaining than requested');
    }

    // Get dynamic fees for buyer and seller
    const { getEffectiveBuyerFeeBps, getEffectiveSellerFeeBps } = require('../services/pricing');
    const { PLAN_CONFIG } = require('./subscription');
    
    const { rows: users } = await query(
      `SELECT id, subscription_plan FROM users WHERE id IN ($1, $2)`,
      [buyerId, listingData.seller_id]
    );
    const buyerPlan = users.find(u => u.id === buyerId)?.subscription_plan || 'starter';
    const sellerPlan = users.find(u => u.id === listingData.seller_id)?.subscription_plan || 'starter';
    
    const [buyerFeeBps, sellerFeeBps] = await Promise.all([
      getEffectiveBuyerFeeBps(buyerPlan, 'annual', PLAN_CONFIG).catch(() => 100),
      getEffectiveSellerFeeBps(sellerPlan, 'annual', PLAN_CONFIG).catch(() => 100)
    ]);

    const pricePerCredit = D(quote.executionPrice);
    const qty = D(quote.quantity);
    const subtotal = pricePerCredit.mul(qty);
    const buyerFee = subtotal.mul(buyerFeeBps).div(10000);
    const sellerFee = subtotal.mul(sellerFeeBps).div(10000);
    const totalFee = buyerFee.plus(sellerFee);
    const gst = totalFee.mul(0.18);
    const buyerPays = subtotal.plus(buyerFee).plus(gst.div(2));
    const sellerGets = subtotal.minus(sellerFee).minus(gst.div(2));
    const platformNet = totalFee.minus(gst);

    // Calculate tax breakdowns
    const taxContext: TaxContext = {
      buyerGstin: null,
      sellerGstin: null,
      platformGstin: process.env.PLATFORM_GSTIN || '27AAAAA0000A1Z5',
      placeOfSupply: '27',
      transactionType: 'B2B'
    };

    const buyerTaxBreakdown = this.taxCalculator.calculate(buyerFee.toNumber(), 'BUYER', taxContext);
    const sellerTaxBreakdown = this.taxCalculator.calculate(sellerFee.toNumber(), 'SELLER', taxContext);

    // Create trade record with CREATED state
    const tradeId = uuidv4();
    const paymentId = uuidv4();
    const creditTransferId = uuidv4();
    const buyerFeeId = uuidv4();
    const sellerFeeId = uuidv4();

    await withTransaction(async (client) => {
      // Lock listing
      await client.query(
        `SELECT * FROM ledger_listings WHERE id = $1 FOR UPDATE`,
        [quote.listingId]
      );

      // Verify listing still active
      const { rows: cl } = await client.query(
        `SELECT * FROM ledger_listings WHERE id = $1 AND active = TRUE`,
        [quote.listingId]
      );
      if (!cl.length) {
        throw new Error('Listing no longer active');
      }

      // Create trade (matches current trades table structure)
      await client.query(
        `INSERT INTO trades (
          id, buyer_id, seller_id, buyer_wallet, seller_wallet,
          batch_id, token_id, listing_id_onchain, quantity,
          price_per_credit_inr, subtotal_inr,
          buyer_fee_inr, seller_fee_inr, total_fee_inr, gst_inr,
          buyer_pays_inr, seller_receives_inr, platform_net_inr,
          price_per_credit_eth, total_eth, eth_inr_rate, fee_eth,
          payment_mode, status, settlement_state, razorpay_order_id,
          buyer_inr_deducted, seller_inr_credited,
          inr_settlement_at, completed_at, idempotency_key, chain_status
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
          $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
          $22,'pending','CREATED',$23,$24,$25,$26,$27,$28,'pending'
        )`,
        [
          tradeId, buyerId, listingData.seller_id, null, null,
          listingData.batch_id || null, listingData.token_id, null, quote.quantity,
          quote.executionPrice, subtotal.toNumber(),
          buyerFee.toNumber(), sellerFee.toNumber(), totalFee.toNumber(), gst.toNumber(),
          buyerPays.toNumber(), sellerGets.toNumber(), platformNet.toNumber(),
          0, 0, 0, 0,
          paymentDetails?.razorpayOrderId ? 'razorpay' : 'inr_wallet',
          paymentDetails?.razorpayOrderId || paymentDetails?.ethTxHash || null,
          true, true,
          idempotencyKey,
          'pending'
        ]
      );

      // Create payment record
      await client.query(
        `INSERT INTO payments (
          payment_id, trade_id, payer_id, payee_id, amount, currency,
          payment_mode, provider, provider_reference, status, idempotency_key
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          paymentId, tradeId, buyerId, listingData.seller_id,
          buyerPays.toNumber(), 'INR',
          paymentDetails?.razorpayOrderId ? 'razorpay' : 'inr_wallet',
          paymentDetails?.razorpayOrderId ? 'razorpay' : 'internal',
          paymentDetails?.razorpayOrderId || paymentDetails?.ethTxHash || `wallet_${paymentId}`,
          'PENDING', idempotencyKey
        ]
      );

      // Create credit transfer record
      await client.query(
        `INSERT INTO credit_transfers (
          transfer_id, trade_id, asset_id, quantity,
          from_custody_type, to_custody_type, status, idempotency_key
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$7)`,
        [
          creditTransferId, tradeId, listingData.batch_id || listingData.token_id, quote.quantity,
          'ledger', 'ledger', 'PENDING', idempotencyKey
        ]
      );

      // Create fee records
      await client.query(
        `INSERT INTO fees (fee_id, trade_id, type, amount, currency, tax_amount, tax_type, cgst_amount, sgst_amount, igst_amount, status)
         VALUES ($1,$2,'BUYER_TRANSACTION_FEE',$3,'INR',$4,$5,$6,$7,$8,'PENDING')`,
        [buyerFeeId, tradeId, buyerFee.toNumber(), buyerTaxBreakdown.totalTax, 
         buyerTaxBreakdown.taxType, buyerTaxBreakdown.cgst, buyerTaxBreakdown.sgst, buyerTaxBreakdown.igst]
      );

      await client.query(
        `INSERT INTO fees (fee_id, trade_id, type, amount, currency, tax_amount, tax_type, cgst_amount, sgst_amount, igst_amount, status)
         VALUES ($1,$2,'SELLER_TRANSACTION_FEE',$3,'INR',$4,$5,$6,$7,$8,'PENDING')`,
        [sellerFeeId, tradeId, sellerFee.toNumber(), sellerTaxBreakdown.totalTax,
         sellerTaxBreakdown.taxType, sellerTaxBreakdown.cgst, sellerTaxBreakdown.sgst, sellerTaxBreakdown.igst]
      );

      // Record initial settlement operation
      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'VALIDATE',
        custodyContext: 'both',
        status: 'COMPLETED',
        inputData: { quoteId: quote.quoteId, quantity: quote.quantity },
        outputData: { tradeId },
        errorMessage: null,
        idempotencyKey: `validate:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });

    // Return created trade
    const { rows } = await query('SELECT * FROM trades WHERE id = $1', [tradeId]);
    return this.mapRowToTrade(rows[0]);
  }

  // ============================================================
  // STATE MACHINE TRANSITIONS
  // ============================================================

  async transitionToValidated(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'VALIDATED', async (client, trade) => {
      // No additional action needed for VALIDATED - it's a marker state
      // indicating payment verified and trade created, awaiting fund reservation
      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'VALIDATE',
        custodyContext: 'both',
        status: 'COMPLETED',
        inputData: { paymentVerified: true },
        outputData: { validated: true },
        errorMessage: null,
        idempotencyKey: `validate:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToFundsReserved(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'FUNDS_RESERVED', async (client, trade) => {
      // Reserve buyer funds based on payment mode
      if (trade.paymentMode === 'inr_wallet') {
        // Debit buyer INR wallet via PaymentService
        await this.paymentService.authorizeInrWalletPayment(trade.paymentId!, trade.buyerId);
      } else if (trade.paymentMode === 'razorpay') {
        // Check payment status and ensure capture is confirmed
        const payment = await this.paymentService.getPayment(trade.paymentId!);
        if (!payment) {
          throw new Error(`Payment not found for trade ${tradeId}`);
        }
        
        const isAutoCapture = payment.metadata?.paymentCapture === true || payment.metadata?.paymentCapture === 'true';
        
        if (payment.status === 'SETTLED') {
          // Already captured (auto-capture confirmed at checkout-verify or manual capture completed)
          // Idempotent: no action needed
        } else if (payment.status === 'AUTHORIZED') {
          if (isAutoCapture) {
            // Auto-capture order but still authorized - this is a race condition or capture delay
            // Attempt to fetch and confirm capture from Razorpay
            const razorpayPaymentId = payment.providerReference;
            if (razorpayPaymentId) {
              const razorpayPayment = await this.paymentService.fetchRazorpayPayment(razorpayPaymentId);
              if (razorpayPayment.status === 'captured') {
                // Capture confirmed - update internal status
                await this.paymentService.captureRazorpayPayment(trade.paymentId!);
              } else if (razorpayPayment.status === 'authorized') {
                // Still authorized - for auto-capture, this is an error condition
                // Don't proceed with settlement until capture is confirmed
                throw new Error(`Auto-capture payment still in AUTHORIZED state. Payment ID: ${razorpayPaymentId}. Capture may have failed or is delayed.`);
              } else {
                throw new Error(`Unexpected Razorpay payment status for auto-capture order: ${razorpayPayment.status}`);
              }
            } else {
              throw new Error(`Auto-capture payment AUTHORIZED but no Razorpay payment ID found`);
            }
          } else {
            // Manual capture order - capture now
            await this.paymentService.captureRazorpayPayment(trade.paymentId!);
          }
        } else {
          throw new Error(`Razorpay payment not in capturable state: ${payment.status}. Auto-capture: ${isAutoCapture}`);
        }
      } else if (trade.paymentMode === 'eth') {
        // ETH escrow handled on-chain by buyer
        await this.verifyEthEscrow(client, trade.paymentId!);
      }

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'RESERVE_FUNDS',
        custodyContext: 'buyer',
        status: 'COMPLETED',
        inputData: { paymentMode: trade.paymentMode },
        outputData: { paymentReserved: true },
        errorMessage: null,
        idempotencyKey: `reserve_funds:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToCreditsReserved(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'CREDITS_RESERVED', async (client, trade) => {
      // For ledger listings, decrement remaining quantity
      await client.query(
        `UPDATE ledger_listings 
         SET amount_remaining = amount_remaining - $1,
             active = CASE WHEN amount_remaining - $1 = 0 THEN FALSE ELSE TRUE END,
             updated_at = NOW()
         WHERE id = $2`,
        [trade.quantity, trade.listingIdOnchain || trade.batchId]
      );

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'RESERVE_CREDITS',
        custodyContext: 'seller',
        status: 'COMPLETED',
        inputData: { quantity: trade.quantity },
        outputData: { creditsReserved: true },
        errorMessage: null,
        idempotencyKey: `reserve_credits:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToSettlementPending(tradeId: string): Promise<void> {
    const trade = await this.getTradeForTransition(tradeId);
    const operations = await this.creditTransferService.executeTransfer(trade);
    
    await this.executeStateTransition(tradeId, 'SETTLEMENT_PENDING', async (client, trade) => {
      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'SUBMIT_CHAIN',
        custodyContext: 'both',
        status: 'IN_PROGRESS',
        inputData: { tradeId },
        outputData: { operations: operations.map(o => o.operationId) },
        errorMessage: null,
        idempotencyKey: `submit_chain:${tradeId}`,
        startedAt: new Date(),
        completedAt: null
      });
    });

    await this.transitionToCreditTransferSubmitted(tradeId, operations);
  }

  async transitionToCreditTransferSubmitted(tradeId: string, operations: CreditTransferOperation[]): Promise<void> {
    await this.executeStateTransition(tradeId, 'CREDIT_TRANSFER_SUBMITTED', async (client, trade) => {
      for (const op of operations) {
        await client.query(
          `INSERT INTO credit_transfer_operations (
            operation_id, transfer_id, type, custody_type,
            from_address, to_address, blockchain_tx_hash, blockchain_log_index,
            chain_id, contract_address, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            op.operationId, trade.creditTransferId, op.type, op.custodyType,
            op.fromAddress, op.toAddress, op.blockchainTxHash, op.blockchainLogIndex,
            op.chainId, op.contractAddress, op.status
          ]
        );
      }

      await client.query(
        `UPDATE credit_transfers SET status = 'SUBMITTED', updated_at = NOW() WHERE transfer_id = $1`,
        [trade.creditTransferId]
      );

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'SUBMIT_CHAIN',
        custodyContext: 'both',
        status: 'COMPLETED',
        inputData: { operations: operations.map(o => o.operationId) },
        outputData: { submitted: true },
        errorMessage: null,
        idempotencyKey: `credit_transfer_submitted:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToCreditTransferConfirmed(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'CREDIT_TRANSFER_CONFIRMED', async (client, trade) => {
      await client.query(
        `UPDATE credit_transfers SET status = 'CONFIRMED', completed_at = NOW(), updated_at = NOW() WHERE transfer_id = $1`,
        [trade.creditTransferId]
      );

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'CONFIRM_CHAIN',
        custodyContext: 'both',
        status: 'COMPLETED',
        inputData: { transferId: trade.creditTransferId },
        outputData: { confirmed: true },
        errorMessage: null,
        idempotencyKey: `confirm_chain:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToPaymentSettled(tradeId: string, paymentDetails: { providerReference: string; capturedAt: Date }): Promise<void> {
    await this.executeStateTransition(tradeId, 'PAYMENT_SETTLED', async (client, trade) => {
      await client.query(
        `UPDATE payments 
         SET status = 'SETTLED', provider_reference = $1, completed_at = $2, updated_at = NOW()
         WHERE payment_id = $3`,
        [paymentDetails.providerReference, paymentDetails.capturedAt, trade.paymentId]
      );

      await client.query(
        `INSERT INTO payment_attempts (attempt_id, payment_id, provider_reference, status, created_at, completed_at)
         VALUES ($1,$2,$3,'SUCCESS',$4,$4)`,
        [uuidv4(), trade.paymentId, paymentDetails.providerReference, paymentDetails.capturedAt]
      );

      // Record buyer wallet transaction with actual balances
      const { rows: buyerBal } = await client.query('SELECT inr_balance FROM users WHERE id = $1', [trade.buyerId]);
      const balanceBefore = D(buyerBal[0]?.inr_balance || 0);
      const balanceAfter = balanceBefore.minus(D(trade.buyerPaysInr || 0));

      await client.query(
        `INSERT INTO wallet_transactions (
          transaction_id, user_id, type, method, amount, balance_before, balance_after,
          reference, trade_id, payment_id, notes, status
        ) VALUES ($1,$2,'debit',$3,$4,$5,$6,$7,$8,$9,$10,'success')`,
        [
          uuidv4(), trade.buyerId, trade.paymentMode, trade.paymentId,
          balanceBefore.toNumber(), balanceAfter.toNumber(),
          `trade:${tradeId}:payment`, tradeId, trade.paymentId,
          `Payment for trade ${tradeId}`
        ]
      );

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'SETTLE_PAYMENT',
        custodyContext: 'buyer',
        status: 'COMPLETED',
        inputData: { paymentId: trade.paymentId },
        outputData: { settled: true },
        errorMessage: null,
        idempotencyKey: `settle_payment:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToFeesCollected(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'FEES_COLLECTED', async (client, trade) => {
      await client.query(
        `UPDATE fees SET status = 'COLLECTED', collected_at = NOW() WHERE trade_id = $1`,
        [tradeId]
      );

      // Get actual fee amounts from fees table
      const { rows: feeRows } = await client.query(
        `SELECT type, amount, tax_amount, cgst_amount, sgst_amount, igst_amount FROM fees WHERE trade_id = $1`,
        [tradeId]
      );
      const buyerFee = feeRows.find((f: any) => f.type === 'BUYER_TRANSACTION_FEE');
      const sellerFee = feeRows.find((f: any) => f.type === 'SELLER_TRANSACTION_FEE');
      const buyerFeeAmt = buyerFee ? D(buyerFee.amount) : D(0);
      const sellerFeeAmt = sellerFee ? D(sellerFee.amount) : D(0);
      const buyerTaxAmt = buyerFee ? D(buyerFee.tax_amount) : D(0);
      const sellerTaxAmt = sellerFee ? D(sellerFee.tax_amount) : D(0);
      const totalFee = buyerFeeAmt.plus(sellerFeeAmt);
      const totalTax = buyerTaxAmt.plus(sellerTaxAmt);
      const platformNet = totalFee.minus(totalTax);

      // Create platform fee aggregate
      await client.query(
        `INSERT INTO platform_fees (
          platform_fee_id, trade_id, buyer_fee_amount, seller_fee_amount,
          total_fee_amount, gst_amount, platform_net_amount, fee_eth, eth_rate,
          payment_mode, status, gst_type, cgst_amount, sgst_amount, igst_amount
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'collected',$11,$12,$13,$14)`,
        [
          uuidv4(), tradeId,
          buyerFeeAmt.toNumber(), sellerFeeAmt.toNumber(),
          totalFee.toNumber(), totalTax.toNumber(), platformNet.toNumber(), 0, 0,
          trade.paymentMode,
          'CGST_SGST', 
          buyerFee ? D(buyerFee.cgst_amount).toNumber() : 0,
          buyerFee ? D(buyerFee.sgst_amount).toNumber() : 0,
          buyerFee ? D(buyerFee.igst_amount).toNumber() : 0
        ]
      );

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'COLLECT_FEES',
        custodyContext: 'platform',
        status: 'COMPLETED',
        inputData: { tradeId },
        outputData: { feesCollected: true },
        errorMessage: null,
        idempotencyKey: `collect_fees:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToSellerPaid(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'SELLER_PAID', async (client, trade) => {
      // Get seller net amount from fees table
      const { rows: feeRows } = await client.query(
        `SELECT amount, tax_amount FROM fees WHERE trade_id = $1 AND type = 'SELLER_TRANSACTION_FEE'`,
        [tradeId]
      );
      const sellerFeeAmount = feeRows.length ? D(feeRows[0].amount).plus(feeRows[0].tax_amount) : D(0);
      const sellerNetAmount = D(trade.sellerGross || 0).minus(sellerFeeAmount);

      // Credit seller INR wallet with NET amount
      await this.paymentService.captureInrWalletPaymentNet(trade.paymentId!, trade.sellerId, sellerNetAmount.toNumber());

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'PAY_SELLER',
        custodyContext: 'seller',
        status: 'COMPLETED',
        inputData: { sellerId: trade.sellerId, sellerNetAmount: sellerNetAmount.toNumber() },
        outputData: { sellerPaid: true },
        errorMessage: null,
        idempotencyKey: `pay_seller:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToBuyerCredited(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'BUYER_CREDITED', async (client, trade) => {
      // Commit the seller's reservation and credit buyer via InventoryService
      await inventoryService.commitReservation({
        sellerId: trade.sellerId,
        buyerId: trade.buyerId,
        assetId: trade.assetId,
        custodyType: trade.sellerCustodyType,
        quantity: trade.quantity,
        tradeId: trade.tradeId,
        listingId: trade.listingIdOnchain != null ? String(trade.listingIdOnchain) : undefined
      });

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'CREDIT_BUYER',
        custodyContext: 'buyer',
        status: 'COMPLETED',
        inputData: { buyerId: trade.buyerId, custodyType: trade.buyerCustodyType, quantity: trade.quantity },
        outputData: { buyerCredited: true },
        errorMessage: null,
        idempotencyKey: `credit_buyer:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  async transitionToSettled(tradeId: string): Promise<void> {
    await this.executeStateTransition(tradeId, 'SETTLED', async (client, trade) => {
      await client.query(
        `UPDATE trades SET status = 'completed', chain_status = 'confirmed', settled_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [tradeId]
      );

      // Publish outbox events for cache invalidation
      await this.publishOutboxEvents(client, tradeId);

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'CREDIT_BUYER',
        custodyContext: 'both',
        status: 'COMPLETED',
        inputData: { tradeId },
        outputData: { settled: true },
        errorMessage: null,
        idempotencyKey: `settled:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  // ============================================================
  // COMPENSATION / FAILURE HANDLING
  // ============================================================

  async compensateFailedTrade(tradeId: string, failurePoint: TradeSettlementState, error: Error): Promise<void> {
    await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM trades WHERE id = $1', [tradeId]);
      if (!rows.length) return;
      const trade = rows[0];

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'COMPENSATE',
        custodyContext: 'both',
        status: 'IN_PROGRESS',
        inputData: { failurePoint, error: error.message },
        outputData: null,
        errorMessage: error.message,
        idempotencyKey: `compensate:${tradeId}:${Date.now()}`,
        startedAt: new Date(),
        completedAt: null
      });

      let compensated = false;
      if (failurePoint === 'VALIDATED') {
        // Payment authorized but not captured - release authorization
        if (trade.currency === 'INR' && trade.paymentMode === 'razorpay') {
          await this.paymentService.releaseRazorpayAuthorization(trade.paymentId!);
        }
        await this.releaseListingReservation(client, trade);
        compensated = true;
      } else if (failurePoint === 'FUNDS_RESERVED' || failurePoint === 'CREDITS_RESERVED' || failurePoint === 'SETTLEMENT_PENDING') {
        await this.refundBuyerFunds(client, trade);
        await this.releaseListingReservation(client, trade);
        compensated = true;
      } else if (failurePoint === 'CREDIT_TRANSFER_SUBMITTED' || failurePoint === 'CREDIT_TRANSFER_CONFIRMED') {
        await client.query(
          `UPDATE trades SET status = 'requires_reconciliation', updated_at = NOW() WHERE id = $1`,
          [tradeId]
        );
        compensated = true;
      } else if (['PAYMENT_SETTLED', 'FEES_COLLECTED', 'SELLER_PAID'].includes(failurePoint)) {
        await client.query(
          `UPDATE trades SET status = 'requires_reconciliation', updated_at = NOW() WHERE id = $1`,
          [tradeId]
        );
        compensated = true;
      }

      await client.query(
        `UPDATE trades SET status = 'failed', updated_at = NOW() WHERE id = $1`,
        [tradeId]
      );

      if (!compensated) {
        await client.query(
          `INSERT INTO compensation_dead_letter (trade_id, failure_point, error_message, compensation_data)
           VALUES ($1, $2, $3, $4)`,
          [tradeId, failurePoint, error.message, JSON.stringify({ failurePoint, tradeState: trade.status })]
        );
      }

      await this.recordSettlementOperation(client, {
        operationId: uuidv4(),
        tradeId,
        type: 'COMPENSATE',
        custodyContext: 'both',
        status: 'COMPLETED',
        inputData: { failurePoint, error: error.message },
        outputData: { compensated, deadLettered: !compensated },
        errorMessage: error.message,
        idempotencyKey: `compensate_complete:${tradeId}`,
        startedAt: new Date(),
        completedAt: new Date()
      });
    });
  }

  // ============================================================
  // PRIVATE HELPERS
  // ============================================================

  private async executeStateTransition(
    tradeId: string, 
    targetState: TradeSettlementState, 
    action: (client: any, trade: Trade) => Promise<void>
  ): Promise<void> {
    await withTransaction(async (client) => {
      const { rows } = await client.query(
        'SELECT * FROM trades WHERE id = $1 FOR UPDATE',
        [tradeId]
      );
      if (!rows.length) throw new Error('Trade not found');

      const trade = this.mapRowToTrade(rows[0]);
      const validTransitions = this.getValidTransitions(trade.settlementState);
      
      if (!validTransitions.includes(targetState)) {
        throw new Error(`Invalid state transition: ${trade.settlementState} -> ${targetState}`);
      }

      await action(client, trade);

      await client.query(
        `UPDATE trades SET settlement_state = $1, updated_at = NOW() WHERE id = $2`,
        [targetState, tradeId]
      );
    });
  }

  private async getTradeForTransition(tradeId: string): Promise<Trade> {
    const { rows } = await query('SELECT * FROM trades WHERE id = $1', [tradeId]);
    if (!rows.length) throw new Error('Trade not found');
    return this.mapRowToTrade(rows[0]);
  }

  private getValidTransitions(currentState: TradeSettlementState): TradeSettlementState[] {
    const transitions: Record<TradeSettlementState, TradeSettlementState[]> = {
      'CREATED': ['VALIDATED', 'FUNDS_RESERVED', 'CANCELLED', 'EXPIRED'],
      'VALIDATED': ['FUNDS_RESERVED', 'CANCELLED', 'EXPIRED'],
      'FUNDS_RESERVED': ['CREDITS_RESERVED', 'FAILED'],
      'CREDITS_RESERVED': ['SETTLEMENT_PENDING', 'FAILED'],
      'SETTLEMENT_PENDING': ['CREDIT_TRANSFER_SUBMITTED', 'FAILED'],
      'CREDIT_TRANSFER_SUBMITTED': ['CREDIT_TRANSFER_CONFIRMED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'CREDIT_TRANSFER_CONFIRMED': ['PAYMENT_SETTLED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'PAYMENT_SETTLED': ['FEES_COLLECTED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'FEES_COLLECTED': ['SELLER_PAID', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'SELLER_PAID': ['BUYER_CREDITED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'BUYER_CREDITED': ['SETTLED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'SETTLED': [],
      'FAILED': ['REQUIRES_RECONCILIATION'],
      'CANCELLED': [],
      'EXPIRED': [],
      'REQUIRES_RECONCILIATION': ['SETTLED', 'FAILED'],
    };
    return transitions[currentState] || [];
  }

  private async recordSettlementOperation(client: any, op: SettlementOperation): Promise<void> {
    await client.query(
      `INSERT INTO settlement_operations (
        operation_id, trade_id, type, custody_context, status,
        input_data, output_data, error_message, idempotency_key, started_at, completed_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        op.operationId, op.tradeId, op.type, op.custodyContext, op.status,
        JSON.stringify(op.inputData), op.outputData ? JSON.stringify(op.outputData) : null,
        op.errorMessage, op.idempotencyKey, op.startedAt, op.completedAt
      ]
    );
  }

  private async authorizeRazorpayPayment(client: any, paymentId: string): Promise<void> {
    await client.query(
      `UPDATE payments SET status = 'AUTHORIZED' WHERE payment_id = $1`,
      [paymentId]
    );
  }

  private async verifyEthEscrow(client: any, paymentId: string): Promise<void> {
    await client.query(
      `UPDATE payments SET status = 'AUTHORIZED' WHERE payment_id = $1`,
      [paymentId]
    );
  }

  /**
   * Get trades that are ready for settlement processing.
   * Uses FOR UPDATE SKIP LOCKED to allow concurrent workers.
   */
  async getTradesReadyForProcessing(limit: number = 50): Promise<Trade[]> {
    const { rows } = await query(
      `SELECT * FROM trades
       WHERE settlement_state IN ('VALIDATED', 'CREATED', 'FUNDS_RESERVED', 'CREDITS_RESERVED', 'SETTLEMENT_PENDING', 'CREDIT_TRANSFER_SUBMITTED', 'CREDIT_TRANSFER_CONFIRMED', 'PAYMENT_SETTLED', 'FEES_COLLECTED', 'SELLER_PAID', 'BUYER_CREDITED')
       ORDER BY created_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [limit]
    );
    return rows.map(this.mapRowToTrade);
  }

  /**
   * Update trade settlement_state with row locking
   */
  async updateSettlementState(tradeId: string, newState: TradeSettlementState): Promise<void> {
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE trades SET settlement_state = $1, updated_at = NOW() WHERE id = $2`,
        [newState, tradeId]
      );
    });
  }

  private async refundBuyerFunds(client: any, trade: Trade): Promise<void> {
    if (trade.currency === 'INR' && trade.paymentMode === 'razorpay') {
      await this.paymentService.refundRazorpayPayment(trade.paymentId!);
    } else if (trade.currency === 'INR' && trade.paymentMode === 'inr_wallet') {
      await client.query(
        `UPDATE users SET inr_balance = inr_balance + $1 WHERE id = $2`,
        [trade.buyerPaysInr, trade.buyerId]
      );
    }
    await client.query(
      `UPDATE payments SET status = 'REFUNDED', updated_at = NOW() WHERE payment_id = $1`,
      [trade.paymentId!]
    );
  }

  private async releaseListingReservation(client: any, trade: Trade): Promise<void> {
    await client.query(
      `UPDATE ledger_listings 
       SET amount_remaining = amount_remaining + $1,
           active = TRUE,
           updated_at = NOW()
       WHERE id = $2`,
      [trade.quantity, trade.listingIdOnchain || trade.batchId]
    );
  }

  private async publishOutboxEvents(client: any, tradeId: string): Promise<void> {
    await client.query(
      `INSERT INTO outbox_events (event_id, aggregate_type, aggregate_id, event_type, payload, created_at)
       VALUES ($1,'Trade',$2,'TradeSettled',jsonb_build_object('tradeId',$2,'status','SETTLED'),NOW())`,
      [uuidv4(), tradeId]
    );
  }

  private mapRowToTrade(row: any): Trade {
    return {
      tradeId: row.id,
      listingId: row.listing_id_onchain || row.batch_id,
      buyerId: row.buyer_id,
      sellerId: row.seller_id,
      assetId: row.batch_id || row.token_id,
      sellerCustodyType: row.seller_custody_type || 'ledger',
      buyerCustodyType: row.buyer_custody_type || 'ledger',
      quantity: Number(row.quantity),
      executionPrice: Number(row.price_per_credit_inr),
      currency: 'INR',
      buyerGross: Number(row.subtotal_inr),
      sellerGross: Number(row.subtotal_inr),
      buyerFeeBps: 0,
      sellerFeeBps: 0,
      paymentId: row.razorpay_order_id,
      creditTransferId: row.credit_transfer_id,
      buyerFeeId: row.buyer_fee_id,
      sellerFeeId: row.seller_fee_id,
      settlementState: row.settlement_state as TradeSettlementState,
      idempotencyKey: row.idempotency_key,
      createdAt: row.created_at,
      settledAt: row.settled_at,
      updatedAt: row.updated_at,
    };
  }
}

// Export types for external use
export type { TradeSettlementState };

export { defaultTaxCalculator };

export { D, toNum, toStr };