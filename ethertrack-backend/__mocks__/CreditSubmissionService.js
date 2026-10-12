// Mock for CreditSubmissionService

class CreditSubmissionService {
  constructor() {
    this.submitCredit = jest.fn().mockResolvedValue({ id: 'sub-test', status: 'pending' });
    this.getSubmission = jest.fn().mockResolvedValue(null);
    this.getAllSubmissions = jest.fn().mockResolvedValue([]);
    this.approveSubmission = jest.fn().mockResolvedValue({ status: 'approved', tokenId: 1 });
    this.rejectSubmission = jest.fn().mockResolvedValue({ status: 'rejected' });
  }

  async submitCredit(data) {
    return this.submitCredit(data);
  }

  async getSubmission(id) {
    return this.getSubmission(id);
  }

  async getAllSubmissions() {
    return this.getAllSubmissions();
  }

  async approveSubmission(id, adminId, reviewType) {
    return this.approveSubmission(id, adminId, reviewType);
  }

  async rejectSubmission(id, adminId, reason) {
    return this.rejectSubmission(id, adminId, reason);
  }
}

module.exports = { CreditSubmissionService };