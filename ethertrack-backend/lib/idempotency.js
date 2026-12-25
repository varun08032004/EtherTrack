/**
 * lib/idempotency.js — EtherTrack
 * Generate unique idempotency keys for deduplication
 */

const crypto = require('crypto');

/**
 * Generate a unique idempotency key with prefix
 * @param {string} prefix - Prefix for the key (e.g., 'req', 'kyc-submit', 'legal-notif')
 * @returns {string} Unique idempotency key
 */
function generateIdempotencyKey(prefix = 'req') {
  const timestamp = Date.now().toString(36);
  const random = crypto.randomBytes(4).toString('hex');
  return `${prefix}-${timestamp}-${random}`;
}

/**
 * Generate a deterministic idempotency key from input data
 * @param {string} prefix - Prefix for the key
 * @param {string} data - Data to hash
 * @returns {string} Deterministic idempotency key
 */
function generateDeterministicKey(prefix, data) {
  const hash = crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
  return `${prefix}-${hash}`;
}

module.exports = {
  generateIdempotencyKey,
  generateDeterministicKey,
};