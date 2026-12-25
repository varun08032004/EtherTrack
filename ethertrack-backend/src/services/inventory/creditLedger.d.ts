declare module '../../../services/creditLedger.js' {
  export const creditLedger: {
    getLedgerBalance(userId: string, tokenId: number): Promise<{ balance: number; total_retired: number; reserved_balance?: number }>;
    transferLedgerOwnership(params: { sellerId: string; buyerId: string; tokenId: number; amount: number; refTable: string; refId: string; note: string }): Promise<{ sellerResult: any; buyerResult: any }>;
    verifyLedgerBalance(userId: string, tokenId: number): Promise<{ matches: boolean; onChain: number; db: number }>;
  };
}