'use strict';
/**
 * Settlement Processor Cron
 * ─────────────────────────────────────────────────────────────────────────────
 * Processes trades through the settlement state machine.
 * Runs every 30 seconds, picks up trades in non-terminal states,
 * and advances them through valid transitions.
 * 
 * Uses FOR UPDATE SKIP LOCKED for safe concurrent processing.
 */

const { safeQuery: query, withTransaction, pool } = require('../db/pool');
const { SettlementEngine } = require('../src/services/settlement/SettlementEngine');
const { getLiveETHRate } = require('../services/minter');
const { settleINRTradeOnChain } = require('../services/minter');
const { logOwnershipChangeOnChain } = require('../services/creditLedger');
const { CreditTransferService } = require('../src/services/credit-transfer/CreditTransferService');
const { PaymentService } = require('../src/services/payment/PaymentService');
const logger = require('../services/logger');

const PROCESS_INTERVAL_MS = 30 * 1000; // 30 seconds
const BATCH_SIZE = 50;
const MAX_RETRIES = 3;

let settlementEngine = null;
let creditTransferService = null;
let paymentService = null;
let isProcessing = false;

async function init() {
  if (settlementEngine) return;
  
  settlementEngine = new SettlementEngine();
  creditTransferService = new CreditTransferService();
  paymentService = new PaymentService();
  
  logger.info('[settlement-processor] Initialized');
}

async function processTrades() {
  if (isProcessing) {
    logger.debug('[settlement-processor] Already processing, skipping');
    return;
  }

  isProcessing = true;
  const startTime = Date.now();

  try {
    // Get trades ready for processing
    const trades = await settlementEngine.getTradesReadyForProcessing(BATCH_SIZE);
    
    if (trades.length === 0) {
      logger.debug('[settlement-processor] No trades to process');
      return;
    }

    logger.info(`[settlement-processor] Processing ${trades.length} trades`);

    for (const trade of trades) {
      try {
        await processTrade(trade);
      } catch (err) {
        logger.error({ 
          err: err.message, 
          tradeId: trade.tradeId,
          settlementState: trade.settlementState 
        }, '[settlement-processor] Trade processing failed');
        
        // Compensate on failure
        try {
          await settlementEngine.compensateFailedTrade(trade.tradeId, trade.settlementState, err);
        } catch (compErr) {
          logger.error({ 
            err: compErr.message, 
            tradeId: trade.tradeId 
          }, '[settlement-processor] Compensation failed');
        }
      }
    }

    const duration = Date.now() - startTime;
    logger.info(`[settlement-processor] Processed ${trades.length} trades in ${duration}ms`);

  } catch (err) {
    logger.error({ err: err.message }, '[settlement-processor] Batch processing failed');
  } finally {
    isProcessing = false;
  }
}

async function processTrade(trade) {
  const state = trade.settlementState;
  
  switch (state) {
    case 'VALIDATED':
      // Transition to FUNDS_RESERVED (capture payment if needed)
      await settlementEngine.transitionToFundsReserved(trade.tradeId);
      break;

    case 'CREATED':
      // CREATED trades should NOT be auto-promoted to VALIDATED.
      // VALIDATED requires explicit payment verification via checkout-verify.
      // If a trade is stuck in CREATED, it means payment verification hasn't completed.
      // For INR wallet trades, we can auto-transition since payment is verified at creation.
      if (trade.paymentMode === 'inr_wallet') {
        logger.info({ tradeId: trade.tradeId }, '[settlement-processor] Auto-validating INR wallet trade');
        await settlementEngine.transitionToValidated(trade.tradeId);
      } else {
        logger.warn({ 
          tradeId: trade.tradeId, 
          paymentMode: trade.paymentMode,
          paymentId: trade.paymentId
        }, '[settlement-processor] Trade stuck in CREATED - payment verification required. Skipping.');
      }
      break;

    case 'FUNDS_RESERVED':
      // Transition to CREDITS_RESERVED
      await settlementEngine.transitionToCreditsReserved(trade.tradeId);
      break;

    case 'CREDITS_RESERVED':
      // Transition to SETTLEMENT_PENDING (submits credit transfers)
      await settlementEngine.transitionToSettlementPending(trade.tradeId);
      break;

    case 'SETTLEMENT_PENDING':
      // Wait for credit transfers to be submitted - handled by event processor
      // Check if transfers are submitted
      break;

    case 'CREDIT_TRANSFER_SUBMITTED':
      // Transition to CREDIT_TRANSFER_CONFIRMED
      await settlementEngine.transitionToCreditTransferConfirmed(trade.tradeId);
      break;

    case 'CREDIT_TRANSFER_CONFIRMED':
      // For INR wallet/Razorpay, payment is already settled via webhook
      // For ETH, check if payment is confirmed
      if (trade.paymentMode === 'eth') {
        // Check ETH payment confirmation
        await checkEthPayment(trade);
      } else if (trade.paymentMode === 'razorpay') {
        // For Razorpay, check if payment was captured via webhook
        await checkRazorpayPayment(trade);
      } else {
        // INR wallet - payment already settled at FUNDS_RESERVED
        await settlementEngine.transitionToPaymentSettled(trade.tradeId, {
          providerReference: trade.paymentId,
          capturedAt: new Date()
        });
      }
      break;

    case 'PAYMENT_SETTLED':
      // Transition to FEES_COLLECTED
      await settlementEngine.transitionToFeesCollected(trade.tradeId);
      break;

    case 'FEES_COLLECTED':
      // Transition to SELLER_PAID
      await settlementEngine.transitionToSellerPaid(trade.tradeId);
      break;

    case 'SELLER_PAID':
      // Transition to BUYER_CREDITED
      await settlementEngine.transitionToBuyerCredited(trade.tradeId);
      break;

    case 'BUYER_CREDITED':
      // Execute on-chain settlement and transition to SETTLED
      await executeOnChainSettlement(trade);
      await settlementEngine.transitionToSettled(trade.tradeId);
      break;

    case 'REQUIRES_RECONCILIATION':
      // Skip - requires manual intervention
      logger.warn({ tradeId: trade.tradeId }, '[settlement-processor] Trade requires reconciliation');
      break;

    default:
      logger.debug({ tradeId: trade.tradeId, state }, '[settlement-processor] No action for state');
  }
}

async function checkEthPayment(trade) {
  // Check if ETH payment has been confirmed on-chain
  const { rows } = await query(
    `SELECT * FROM trades WHERE id = $1`,
    [trade.tradeId]
  );
  
  if (!rows.length) return;
  
  const t = rows[0];
  if (t.chain_status === 'confirmed') {
    await settlementEngine.transitionToPaymentSettled(trade.tradeId, {
      providerReference: t.chain_tx_hash,
      capturedAt: new Date()
    });
  }
}

async function checkRazorpayPayment(trade) {
  // Check if Razorpay payment has been captured via webhook
  const { rows } = await query(
    `SELECT p.*, pa.provider_reference, pa.status as attempt_status
     FROM payments p
     LEFT JOIN payment_attempts pa ON pa.payment_id = p.payment_id
     WHERE p.payment_id = $1
     ORDER BY pa.created_at DESC
     LIMIT 1`,
    [trade.paymentId]
  );
  
  if (!rows.length) {
    logger.warn({ tradeId: trade.tradeId, paymentId: trade.paymentId }, '[settlement-processor] No payment record found for Razorpay trade');
    return;
  }
  
  const payment = rows[0];
  
  // If payment is already settled, transition
  if (payment.status === 'SETTLED' || payment.attempt_status === 'SUCCESS') {
    await settlementEngine.transitionToPaymentSettled(trade.tradeId, {
      providerReference: payment.provider_reference || payment.attempt_status,
      capturedAt: new Date()
    });
    return;
  }
  
  // If payment is authorized, try to capture (for manual capture orders)
  if (payment.status === 'AUTHORIZED' && payment.metadata?.paymentCapture === false) {
    try {
      await paymentService.captureRazorpayPayment(trade.paymentId);
      await settlementEngine.transitionToPaymentSettled(trade.tradeId, {
        providerReference: payment.provider_reference,
        capturedAt: new Date()
      });
    } catch (err) {
      logger.error({ err: err.message, tradeId: trade.tradeId }, '[settlement-processor] Failed to capture Razorpay payment');
    }
  }
}

async function executeOnChainSettlement(trade) {
  const paymentMode = trade.paymentMode;
  // Get the correct tokenId from the trade's batch or asset
  const { rows: batchRows } = await query(
    `SELECT token_id FROM carbon_batches WHERE id = $1`,
    [trade.batchId || trade.assetId]
  );
  const tokenId = batchRows.length ? batchRows[0].token_id : trade.assetId;
  
  try {
    if (trade.sellerCustodyType === 'onchain' && trade.buyerCustodyType === 'onchain') {
      // Both on-chain - settleINRTradeOnChain or ETH already handled
      logger.info({ tradeId: trade.tradeId }, '[settlement-processor] On-chain settlement already handled');
    } 
    else if (trade.sellerCustodyType === 'ledger' && trade.buyerCustodyType === 'ledger') {
      // Ledger to ledger - credit transfer already executed via CreditTransferService
      logger.info({ tradeId: trade.tradeId }, '[settlement-processor] Ledger transfer already executed');
      
      // Ensure on-chain logging for ledger trades
      const { logOwnershipChangeOnChain } = require('../services/creditLedger');
      try {
        await logOwnershipChangeOnChain({
          userId: trade.sellerId,
          tokenId,
          amountDelta: -trade.quantity,
          actionType: 'SELL',
          refTable: 'trades',
          refId: trade.tradeId,
          note: `Sell for trade ${trade.tradeId}`,
        });
        await logOwnershipChangeOnChain({
          userId: trade.buyerId,
          tokenId,
          amountDelta: trade.quantity,
          actionType: 'BUY',
          refTable: 'trades',
          refId: trade.tradeId,
          note: `Buy for trade ${trade.tradeId}`,
        });
      } catch (logErr) {
        logger.warn({ err: logErr.message, tradeId: trade.tradeId }, 'On-chain logging failed for ledger trade (trade unaffected)');
      }
    }
    else if (trade.sellerCustodyType === 'onchain' && trade.buyerCustodyType === 'ledger') {
      // On-chain to ledger - need to call settleINRTradeOnChain then ledger credit
      if (paymentMode === 'razorpay' || paymentMode === 'inr_wallet') {
        const result = await settleINRTradeOnChain({
          listingIdOnchain: trade.listingId,
          buyerWallet: trade.buyerWallet || process.env.CUSTODY_WALLET_ADDRESS,
          amount: trade.quantity,
          priceINRPaise: Math.round(trade.executionPrice * 100),
          dbTradeId: trade.tradeId,
          payMode: paymentMode === 'razorpay' ? 'razorpay' : 'inr',
          timestamp: Math.floor(Date.now() / 1000),
        });
        
        await query(
          `UPDATE trades SET chain_tx_hash = $1, chain_block = $2, chain_status = 'confirmed' WHERE id = $3`,
          [result.txHash, result.blockNumber, trade.tradeId]
        );
      }
    }
    else if (trade.sellerCustodyType === 'ledger' && trade.buyerCustodyType === 'onchain') {
      // Ledger to on-chain - need to transfer from custody wallet to buyer
      const { logOwnershipChangeOnChain } = require('../services/creditLedger');
      const result = await logOwnershipChangeOnChain({
        userId: trade.buyerId,
        tokenId,
        amountDelta: trade.quantity,
        actionType: 'BUY',
        refTable: 'trades',
        refId: trade.tradeId,
        note: `Buy for trade ${trade.tradeId}`,
      });
      
      await query(
        `UPDATE trades SET chain_tx_hash = $1, chain_block = $2, chain_status = 'confirmed' WHERE id = $3`,
        [result.txHash, result.blockNumber, trade.tradeId]
      );
    }

    // Issue ownership certificate
    const { issueOwnershipCertificate } = require('../services/certificates');
    try {
      await issueOwnershipCertificate({
        userId: trade.buyerId,
        tokenId,
        quantity: trade.quantity,
        tradeId: trade.tradeId,
        custodyModel: trade.buyerCustodyType === 'onchain' ? 'wallet' : 'pooled',
      });
    } catch (certErr) {
      logger.warn({ err: certErr.message, tradeId: trade.tradeId }, 'Certificate issuance failed (trade unaffected)');
    }

    // Invalidate cache
    const cacheStrategy = require('../services/cacheStrategy');
    cacheStrategy.invalidate(cacheStrategy.KEYS.portfolioCredits(trade.buyerId));
    cacheStrategy.invalidate(cacheStrategy.KEYS.portfolioBought(trade.buyerId));
    cacheStrategy.invalidate(cacheStrategy.KEYS.portfolioCredits(trade.sellerId));
    cacheStrategy.invalidate(cacheStrategy.KEYS.portfolioBought(trade.sellerId));

    // Notifications
    const { createNotification } = require('../routes/notifications');
    try {
      await Promise.all([
        createNotification(trade.buyerId, 'TRADE', 'Purchase Complete',
          `${trade.quantity} credits purchased — Settlement confirmed`,
          '/portfolio', { tradeId: trade.tradeId, quantity: trade.quantity }).catch(() => {}),
        createNotification(trade.sellerId, 'TRADE', 'Credits Sold',
          `${trade.quantity} credits sold — Settlement confirmed`,
          '/wallet', { tradeId: trade.tradeId, quantity: trade.quantity }).catch(() => {}),
      ]);
    } catch {}

  } catch (err) {
    logger.error({ err: err.message, tradeId: trade.tradeId }, '[settlement-processor] On-chain settlement failed');
    throw err;
  }
}

// Start the processor
async function start() {
  await init();
  logger.info('[settlement-processor] Starting cron');
  
  setInterval(processTrades, PROCESS_INTERVAL_MS);
  
  // Also process once at startup
  setTimeout(processTrades, 5000);
}

if (require.main === module) {
  start().catch(err => {
    logger.error({ err: err.message }, '[settlement-processor] Failed to start');
    process.exit(1);
  });
}

module.exports = { processTrades, init, start };