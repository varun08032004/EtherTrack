// Mock for ../src/services/fee/FeeService
function MockFeeService(taxCalculator, platformFeeBps, platformGstin, placeOfSupply) {
  this.taxCalculator = taxCalculator;
  this.platformFeeBps = platformFeeBps;
  this.platformGstin = platformGstin;
  this.placeOfSupply = placeOfSupply;
}
MockFeeService.prototype.calculateFees = jest.fn().mockResolvedValue({
  platformFee: 100,
  buyerFee: 50,
  sellerFee: 50,
  cgst: 9,
  sgst: 9,
  igst: 0,
  totalTax: 18,
  totalFee: 200,
});
MockFeeService.prototype.getFee = jest.fn().mockResolvedValue(100);
MockFeeService.prototype.collectFees = jest.fn().mockResolvedValue({});
module.exports = { FeeService: MockFeeService };