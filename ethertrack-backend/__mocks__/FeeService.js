// Mock for FeeService

class FeeService {
  constructor(taxCalculator = {}, platformFeeBps = 100, platformGstin = '27AAAAA0000A1Z5', placeOfSupply = '27') {
    this.taxCalculator = taxCalculator;
    this.platformFeeBps = platformFeeBps;
    this.platformGstin = platformGstin;
    this.placeOfSupply = placeOfSupply;
    
    // All methods as jest.fn() for test mocking
    this.calculateFees = jest.fn((grossAmount, buyerFeeBps, sellerFeeBps) => {
      const buyerFee = Math.floor((grossAmount * buyerFeeBps) / 10000);
      const sellerFee = Math.floor((grossAmount * sellerFeeBps) / 10000);

      const taxContext = {
        buyerGstin: null,
        sellerGstin: null,
        platformGstin: this.platformGstin,
        placeOfSupply: this.placeOfSupply,
        transactionType: 'B2B'
      };

      const buyerTax = this.taxCalculator?.calculate?.(buyerFee, 'BUYER', taxContext) || { totalTax: 0 };
      const sellerTax = this.taxCalculator?.calculate?.(sellerFee, 'SELLER', taxContext) || { totalTax: 0 };

      const buyerTotalDebit = grossAmount + buyerFee + buyerTax.totalTax;
      const sellerNetCredit = grossAmount - sellerFee - sellerTax.totalTax;
      const platformRevenue = buyerFee + sellerFee;
      const platformTaxLiability = buyerTax.totalTax + sellerTax.totalTax;

      return {
        buyerFee,
        sellerFee,
        buyerTax,
        sellerTax,
        buyerTotalDebit,
        sellerNetCredit,
        platformRevenue,
        platformTaxLiability
      };
    });
    
    this.createFeeRecords = jest.fn().mockResolvedValue({ success: true });
    this.markFeesCollected = jest.fn().mockResolvedValue({ success: true });
    this.getFeeRecords = jest.fn().mockResolvedValue([]);
  }
}

module.exports = { FeeService };