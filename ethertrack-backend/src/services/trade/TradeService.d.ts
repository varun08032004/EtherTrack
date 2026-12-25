// Mock for ../trade/TradeService.js
import { SettlementEngine } from '../settlement/SettlementEngine.js';
import { ListingService } from '../listing/ListingService.js';

export class TradeService {
  constructor(settlementEngine: SettlementEngine, listingService: ListingService);
  getQuote(listingId: string, quantity: number, buyerId: string, paymentMode: string): Promise<any>;
  createTrade(quote: any, buyerId: string, paymentDetails?: any): Promise<any>;
  getTrade(tradeId: string): Promise<any | null>;
  getTradeHistory(userId: string, params?: any): Promise<any>;
  getTradeStats(userId?: string): Promise<any>;
  verifyTradeOnChain(tradeId: string): Promise<any>;
}