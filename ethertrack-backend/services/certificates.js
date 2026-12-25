// services/certificates.js
// ─────────────────────────────────────────────────────────────────────────────
// Shared certificate-ID generation + DB record + email, used by both wallet-based
// and ledger-based (wallet-free) purchase/retirement flows. Keeps cert_id
// format consistent with the existing retirement flow in
// routes/retirementApproval.js (CERT-<tokenId>-<random>).
// ─────────────────────────────────────────────────────────────────────────────

const { safeQuery: query } = require('../db/pool');
const { generateCertificatePDF } = require('./invoice');
const { sendCertificateEmail } = require('./email');

const generateCertId = (tokenId) =>
  `CERT-${String(tokenId).padStart(8, '0')}-${Date.now().toString(36).toUpperCase().slice(-6)}`;

/**
 * Creates an Ownership certificate — issued the moment a buyer actually
 * receives credits, whether via a real on-chain transfer (wallet-based) or
 * a CreditLedger log entry (wallet-free). This is the "proof of purchase"
 * that was missing — previously only retirement produced a certificate.
 */
const issueOwnershipCertificate = async ({
  userId, tokenId, quantity, tradeId, ledgerEntryId, txHash, blockNumber, custodyModel = 'wallet',
  sendEmail = true
}) => {
  const certId = generateCertId(tokenId);
  await query(
    `INSERT INTO certificates
       (cert_id, cert_type, user_id, trade_id, ledger_entry_id, token_id,
        quantity, custody_model, tx_hash, block_number)
     VALUES ($1,'OWNERSHIP',$2,$3,$4,$5,$6,$7,$8,$9)`,
    [certId, userId, tradeId || null, ledgerEntryId || null, tokenId,
     quantity, custodyModel, txHash || null, blockNumber || null]
  );

  if (sendEmail) {
    sendOwnershipCertificateEmail(userId, certId, tokenId, quantity, txHash).catch(e => 
      console.error('[certificates] Email send failed:', e.message)
    );
  }

  return certId;
};

/**
 * Creates a Retirement certificate. Wallet-based retirements already
 * generate their own cert_id inline in routes/retirementApproval.js — this
 * is for the wallet-free (ledger) retirement path, keeping both consistent
 * in the same `certificates` table.
 */
const issueRetirementCertificate = async ({
  userId, tokenId, quantity, ledgerEntryId, txHash, blockNumber, custodyModel = 'pooled',
  sendEmail = true
}) => {
  const certId = generateCertId(tokenId);
  await query(
    `INSERT INTO certificates
       (cert_id, cert_type, user_id, ledger_entry_id, token_id,
        quantity, custody_model, tx_hash, block_number)
     VALUES ($1,'RETIREMENT',$2,$3,$4,$5,$6,$7,$8)`,
    [certId, userId, ledgerEntryId || null, tokenId,
     quantity, custodyModel, txHash || null, blockNumber || null]
  );

  if (sendEmail) {
    sendRetirementCertificateEmail(userId, certId, tokenId, quantity, txHash).catch(e => 
      console.error('[certificates] Email send failed:', e.message)
    );
  }

  return certId;
};

async function sendOwnershipCertificateEmail(userId, certId, tokenId, quantity, txHash) {
  try {
    const { rows: userRows } = await query(`SELECT full_name, email FROM users WHERE id = $1`, [userId]);
    const user = userRows[0] || {};
    if (!user.email) return;

    const { rows: batchRows } = await query(`SELECT project_name, standard, registry_serial FROM carbon_batches WHERE token_id = $1 LIMIT 1`, [tokenId]);
    const batch = batchRows[0] || {};

    const pdfBuffer = await generateCertificatePDF({
      certId,
      certType: 'OWNERSHIP',
      userName: user.full_name || '',
      userEmail: user.email,
      projectName: batch.project_name || 'Carbon Credits',
      standard: batch.standard,
      registrySerial: batch.registry_serial,
      vintageYear: batch.vintage_year,
      quantity,
      custodyModel: 'pooled',
      txHash,
      blockNumber: null,
      createdAt: new Date().toISOString(),
    });

    await sendCertificateEmail(user.email, {
      name: user.full_name || '',
      certId,
      certType: 'OWNERSHIP',
      projectName: batch.project_name || 'Carbon Credits',
      quantity,
      verifyUrl: `${process.env.FRONTEND_URL || 'https://app.ethertrack.in'}/verify/${certId}`,
    }, {
      attachments: [{
        filename: `EtherTrack-Certificate-${certId}.pdf`,
        content: pdfBuffer,
      }],
    });
  } catch (e) {
    console.error('[certificates] Ownership cert email failed:', e.message);
  }
}

async function sendRetirementCertificateEmail(userId, certId, tokenId, quantity, txHash) {
  try {
    const { rows: userRows } = await query(`SELECT full_name, email FROM users WHERE id = $1`, [userId]);
    const user = userRows[0] || {};
    if (!user.email) return;

    const { rows: batchRows } = await query(`SELECT project_name, standard, registry_serial FROM carbon_batches WHERE token_id = $1 LIMIT 1`, [tokenId]);
    const batch = batchRows[0] || {};

    const pdfBuffer = await generateCertificatePDF({
      certId,
      certType: 'RETIREMENT',
      userName: user.full_name || '',
      userEmail: user.email,
      projectName: batch.project_name || 'Carbon Credits',
      standard: batch.standard,
      registrySerial: batch.registry_serial,
      vintageYear: batch.vintage_year,
      quantity,
      custodyModel: 'pooled',
      txHash,
      blockNumber: null,
      createdAt: new Date().toISOString(),
    });

    await sendCertificateEmail(user.email, {
      name: user.full_name || '',
      certId,
      certType: 'RETIREMENT',
      projectName: batch.project_name || 'Carbon Credits',
      quantity,
      verifyUrl: `${process.env.FRONTEND_URL || 'https://app.ethertrack.in'}/verify/${certId}`,
    }, {
      attachments: [{
        filename: `EtherTrack-Retirement-Certificate-${certId}.pdf`,
        content: pdfBuffer,
      }],
    });
  } catch (e) {
    console.error('[certificates] Retirement cert email failed:', e.message);
  }
}

module.exports = { generateCertId, issueOwnershipCertificate, issueRetirementCertificate };