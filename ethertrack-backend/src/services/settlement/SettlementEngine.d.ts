// Mock for ../settlement/SettlementEngine.js
export class SettlementEngine {
  constructor(taxCalculator?: any, paymentService?: any, creditTransferService?: any);
  generateQuote(listingId: string, quantity: number, buyerId: string, paymentMode: string): Promise<any>;
  createTradeFromQuote(quote: any, buyerId: string, idempotencyKey: string, paymentDetails?: any): Promise<any>;
  executeStateTransition(tradeId: string, targetState: string, context?: any): Promise<any>;
  getTradeForTransition(tradeId: string): Promise<any>;
  recordSettlementOperation(operation: any): Promise<any>;
  transitionToValidated(tradeId: string): Promise<any>;
  transitionToFundsReserved(tradeId: string): Promise<any>;
  transitionToCreditsReserved(tradeId: string): Promise<any>;
  transitionToSettlementPending(tradeId: string): Promise<any>;
  transitionToCreditTransferSubmitted(tradeId: string, operations: any[]): Promise<any>;
  transitionToCreditTransferConfirmed(tradeId: string): Promise<any>;
  transitionToPaymentSettled(tradeId: string, paymentDetails: any): Promise<any>;
  transitionToFeesCollected(tradeId: string): Promise<any>;
  transitionToSellerPaid(tradeId: string): Promise<any>;
  transitionToBuyerCredited(tradeId: string): Promise<any>;
  transitionToSettled(tradeId: string): Promise<any>;
  compensateFailedTrade(tradeId: string, reason: string): Promise<any>;
  getTrade(tradeId: string): Promise<any>;
  updateTradeState(tradeId: string, state: string): Promise<any>;
}