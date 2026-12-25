// Mock for ../services/certificates
module.exports = {
  issueRetirementCertificate: jest.fn().mockResolvedValue({ certificateId: 'cert_' + Date.now(), pdfUrl: 'https://example.com/cert.pdf' }),
  issueOwnershipCertificate: jest.fn().mockResolvedValue({ certificateId: 'cert_' + Date.now(), pdfUrl: 'https://example.com/cert.pdf' }),
};