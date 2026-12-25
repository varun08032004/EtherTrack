// Mock for ../services/creditLedger
const { pool } = require('../db/pool');

module.exports = {
  getLedgerBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
  verifyLedgerBalance: jest.fn().mockResolvedValue({ matches: true, db: 1000, onChain: 1000 }),
  logRetirementOnChain: jest.fn().mockImplementation(async ({ userId, tokenId, amount, refTable, refId }) => {
    const txHash = '0x' + '1'.repeat(64);
    const blockNumber = 12345;
    const certId = 'cert_' + txHash;
    await pool.query(
      `INSERT INTO retirements (retired_by, token_id, amount, tx_hash, block_number, status, certificate_id, cert_id)
       VALUES ($1, $2, $3, $4, $5, 'completed', $6, $6)
       ON CONFLICT DO NOTHING`,
      [userId, tokenId, amount, txHash, blockNumber, certId]
    );
    return { txHash, blockNumber };
  }),
};