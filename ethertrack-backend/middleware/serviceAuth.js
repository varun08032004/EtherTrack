'use strict';
// middleware/serviceAuth.js
//
// Separate from the normal `authenticate` (user session/JWT) middleware.
// This gates server-to-server calls from the internal ops ERP (etpl_ops),
// per SRS §18.8: "the ERP integrates via the platform's own API, read-only,
// using a scoped service-account token. No shared database, no shared
// codebase, and no write access in either direction."
//
// The token is a single shared secret (OPS_SYNC_SERVICE_TOKEN) checked with
// a timing-safe comparison. It is intentionally NOT a user JWT — there is no
// "ops service user" in the users table, and this must keep working even if
// every human admin account is locked out.
//
// Optional defense-in-depth: OPS_SYNC_ALLOWED_IPS restricts calls to a known
// set of source IPs (e.g. your etpl_ops server's static egress IP on Render).
// Leave it unset locally — it's skipped entirely when not configured, so
// localhost dev keeps working with just the token.

const crypto = require('crypto');
const { safeQuery } = require('../db/pool');

function timingSafeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  // Pad to equal length before comparing so mismatched lengths don't short
  // circuit before reaching timingSafeEqual (avoids leaking length via timing).
  const maxLen = Math.max(bufA.length, bufB.length, 1);
  const paddedA = Buffer.concat([bufA], maxLen);
  const paddedB = Buffer.concat([bufB], maxLen);
  const equal = crypto.timingSafeEqual(paddedA, paddedB);
  return equal && bufA.length === bufB.length;
}

function getClientIp(req) {
  // Render (and most PaaS) sit behind a proxy — trust x-forwarded-for's
  // first hop only if 'trust proxy' is set correctly on the express app.
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress;
}

// Audit logging for service token usage
async function logServiceTokenAudit(tokenName, req, res, startTime, error = null) {
  try {
    const durationMs = Date.now() - startTime;
    await safeQuery(
      `INSERT INTO service_token_audit_log 
       (token_name, endpoint, method, client_ip, user_agent, status_code, request_body, response_body, duration_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        tokenName,
        req.originalUrl || req.url,
        req.method,
        getClientIp(req),
        req.headers['user-agent'] || '',
        res.statusCode,
        req.body ? JSON.stringify(req.body).substring(0, 10000) : null,
        error ? JSON.stringify({ error: error.message }).substring(0, 10000) : null,
        durationMs
      ]
    );
  } catch (e) {
    // Don't fail the request if audit logging fails
    console.error('[serviceAuth] Audit log failed:', e.message);
  }
}

function requireServiceToken(req, res, next) {
  const startTime = Date.now();
  const tokenName = 'OPS_SYNC_SERVICE_TOKEN';
  const configured = process.env[tokenName];
  
  if (!configured) {
    console.error('[serviceAuth] OPS_SYNC_SERVICE_TOKEN is not set — refusing all service calls');
    return res.status(503).json({ error: 'Service integration not configured' });
  }

  const provided = req.headers['x-service-token'];
  if (!provided || !timingSafeEqual(provided, configured)) {
    console.warn(`[serviceAuth] rejected service call from ${getClientIp(req)} — bad or missing token`);
    logServiceTokenAudit(tokenName, req, res, startTime, new Error('Invalid token'));
    return res.status(401).json({ error: 'Invalid or missing service token' });
  }

  // Optional IP allowlist. Unset OPS_SYNC_ALLOWED_IPS entirely to disable
  // (e.g. for localhost dev, where the caller's IP isn't fixed/known).
  const allowlist = (process.env.OPS_SYNC_ALLOWED_IPS || '')
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);

  if (allowlist.length > 0) {
    const clientIp = getClientIp(req);
    const normalizedClientIp = clientIp?.replace('::ffff:', ''); // strip IPv4-mapped IPv6 prefix
    if (!allowlist.includes(normalizedClientIp)) {
      console.warn(`[serviceAuth] rejected service call — IP ${normalizedClientIp} not in allowlist`);
      logServiceTokenAudit(tokenName, req, res, startTime, new Error('IP not allowed'));
      return res.status(403).json({ error: 'Source not permitted' });
    }
  }

  req.isServiceCall = true;
  
  // Log successful completion after response finishes
  res.on('finish', () => logServiceTokenAudit(tokenName, req, res, startTime));
  
  next();
}

// requireServiceTokenFor(tokenEnvName, ipsEnvName?) — factory for the
// additional scoped WRITE surfaces (corporate activation, coupons, pricing).
// Same blast-radius-isolation reasoning as the corporate-write token already
// documented in services/platformClient.js on the ERP side: each write
// surface gets its OWN token under its OWN env var, so a leak of one never
// grants access to another, and none of them grant access to the read-only
// OPS_SYNC_SERVICE_TOKEN surface (or vice versa).
function requireServiceTokenFor(tokenEnvName, ipsEnvName = null) {
  return function (req, res, next) {
    const startTime = Date.now();
    const configured = process.env[tokenEnvName];
    if (!configured) {
      console.error(`[serviceAuth] ${tokenEnvName} is not set — refusing all calls to this surface`);
      return res.status(503).json({ error: 'Service integration not configured' });
    }

    const provided = req.headers['x-service-token'];
    if (!provided || !timingSafeEqual(provided, configured)) {
      console.warn(`[serviceAuth] rejected ${tokenEnvName} call from ${getClientIp(req)} — bad or missing token`);
      logServiceTokenAudit(tokenEnvName, req, res, startTime, new Error('Invalid token'));
      return res.status(401).json({ error: 'Invalid or missing service token' });
    }

    const allowlist = (process.env[ipsEnvName || `${tokenEnvName}_ALLOWED_IPS`] || '')
      .split(',')
      .map((ip) => ip.trim())
      .filter(Boolean);

    if (allowlist.length > 0) {
      const clientIp = getClientIp(req);
      const normalizedClientIp = clientIp?.replace('::ffff:', '');
      if (!allowlist.includes(normalizedClientIp)) {
        console.warn(`[serviceAuth] rejected ${tokenEnvName} call — IP ${normalizedClientIp} not in allowlist`);
        logServiceTokenAudit(tokenEnvName, req, res, startTime, new Error('IP not allowed'));
        return res.status(403).json({ error: 'Source not permitted' });
      }
    }

    req.isServiceCall = true;
    res.on('finish', () => logServiceTokenAudit(tokenEnvName, req, res, startTime));
    next();
  };
}

module.exports = { requireServiceToken, requireServiceTokenFor };