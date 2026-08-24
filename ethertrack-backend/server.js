// server.js — EtherTrack API
// PRODUCTION HARDENED — v17

'use strict';

require('dotenv').config();

const IS_PROD = process.env.NODE_ENV === 'production';

const REQUIRED_ENV = [
  'DATABASE_URL',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'TOTP_ENCRYPTION_KEY',
  'COOKIE_SECRET',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'PINATA_API_KEY',
  'PINATA_SECRET_KEY',
  'FRONTEND_URL',
  ...(IS_PROD ? ['ERP_CREDS_KEY'] : []),
];

const MISSING_ENV = REQUIRED_ENV.filter(k => !process.env[k]);
if (MISSING_ENV.length) {
  console.error(`\n⛔  FATAL: Missing required environment variables:\n   ${MISSING_ENV.join('\n   ')}\n`);
  process.exit(1);
}

const { validateEncryptionKey } = require('./lib/totpEncryption');
if (!validateEncryptionKey(process.env.TOTP_ENCRYPTION_KEY)) {
  console.error('\n⛔  FATAL: TOTP encryption key validation failed. Server will not start.\n');
  process.exit(1);
}

// All requires at the top
const http         = require('http');
const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const rateLimit    = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const compression  = require('compression');
const crypto       = require('crypto');
const path         = require('path');
const context      = require('@opentelemetry/api').context;

const logger = require('./services/logger');
const { featureFlags } = require('./lib/featureFlags');
const { safeQuery: query, withTransaction } = require('./db/pool');
const { validateEncryptionKey: _validateEncryptionKey } = require('./lib/totpEncryption');

// Route requires
const authRoutes              = require('./routes/auth');
const walletRoutes            = require('./routes/wallet');
const registryRoutes          = require('./routes/registry');
const transactionRoutes       = require('./routes/transactions');
const emissionRoutes          = require('./routes/emissions');
const emissionCalculationRoutes = require('./routes/emissionCalculation');
const emissionFactorRoutes    = require('./routes/emissionFactors');
const mrvRoutes               = require('./routes/mrv');
const institutionalRoutes     = require('./routes/institutional');
const kycRoutes               = require('./routes/kyc');
const adminRoutes             = require('./routes/admin');
const portfolioRoutes         = require('./routes/portfolio');
const verifyRoutes            = require('./routes/verify');
const invoiceVerifyRoutes     = require('./routes/invoiceVerify');
const opsIntegrationRoutes    = require('./routes/opsIntegration');
const opsIntegrationCorporateRoutes = require('./routes/opsIntegrationCorporate');
const opsIntegrationCouponsRoutes   = require('./routes/opsIntegrationCoupons');
const opsIntegrationPricingRoutes   = require('./routes/opsIntegrationPricing');
const tradeRoutes             = require('./routes/trades');
const marketRoutes            = require('./routes/market');
const ipfsRoutes              = require('./routes/ipfsRoute');
const certPDFRoutes           = require('./routes/certificatePDF');
const blockchain              = require('./services/blockchain');
const userRoutes              = require('./routes/user');
const watchlistRoutes         = require('./routes/watchlist');
const certificateRoutes       = require('./routes/certificates');
const entitiesRoutes          = require('./routes/entities');
const auditRoutes             = require('./routes/audit');
const auditorVerificationRoutes  = require('./routes/auditor-verification');
const auditorAccessRoutes     = require('./routes/audit-auditor-access');
const brsrRoutes              = require('./routes/brsr');
const brsrDataRoutes          = require('./routes/brsrDataRoutes');
const patRoutes               = require('./routes/pat');
const cctsRoutes              = require('./routes/ccts');
const alertRoutes             = require('./routes/alerts');
const healthRoutes            = require('./routes/health');
const erpRoutes               = require('./src/routes/erpIntegrationRoutes').default;

const app    = express();
const server = http.createServer(app);
const PORT   = parseInt(process.env.PORT || '5000', 10);

app.set('trust proxy', 1);

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','X-CSRF-Token','X-Requested-With'],
}));

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

const csrf = require('csurf');
const csrfProtection = csrf({ cookie: true });

const CSRF_SKIP_PREFIX = [
  '/api/auth',
  '/api/kyc/submit',
  '/api/invoices/verify',
  '/api/market',
  '/api/ops-integration',
  '/api/erp',
];

app.use((req, res, next) => {
  if (CSRF_SKIP_PREFIX.some(prefix => req.path.startsWith(prefix))) {
    return next();
  }
  csrfProtection(req, res, next);
});

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { error: 'Too many requests, please try again later.' }
}));

// Mount API routes
app.use('/api/health', healthRoutes);
app.use('/api/erp', erpRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/registry', registryRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/emissions', emissionRoutes);
app.use('/api/emission-calculation', emissionCalculationRoutes);
app.use('/api/emission-factors', emissionFactorRoutes);
app.use('/api/mrv', mrvRoutes);
app.use('/api/institutional', institutionalRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/verify', verifyRoutes);
app.use('/api/invoices', invoiceVerifyRoutes);
app.use('/api/ops-integration', opsIntegrationRoutes);
app.use('/api/ops-integration/corporate', opsIntegrationCorporateRoutes);
app.use('/api/ops-integration/coupons', opsIntegrationCouponsRoutes);
app.use('/api/ops-integration/pricing', opsIntegrationPricingRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/ipfs', ipfsRoutes);
app.use('/api/certificates/pdf', certPDFRoutes);
app.use('/api/user', userRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/entities', entitiesRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/auditor-verification', auditorVerificationRoutes);
app.use('/api/audit-auditor-access', auditorAccessRoutes);
app.use('/api/brsr', brsrRoutes);
app.use('/api/brsr-data', brsrDataRoutes);
app.use('/api/pat', patRoutes);
app.use('/api/ccts', cctsRoutes);
app.use('/api/alerts', alertRoutes);

const settlementEngine = require('./src/services/settlement/SettlementEngine');

// ── Start HTTP server ───────────────────────────────────────────────────────
server.listen(PORT, (err) => {
    if (err) {
      console.error('❌ Server failed to start:', err);
      process.exit(1);
    }
    console.log(`\n🚀 EtherTrack API running on port ${PORT}`);
    console.log(`   Environment : ${process.env.NODE_ENV}`);
    console.log(`   Health      : http://localhost:${PORT}/health\n`);
    
    try {
      const { init: initSocket } = require('./services/socketServer');
      initSocket(server);
      console.log('🔌 Socket.io initialised');
    } catch {
      console.warn('⚠️  Socket.io not available');
    }
    
    if (featureFlags.get('blockchain.enabled')) {
      if (process.env.ALCHEMY_RPC && process.env.MARKETPLACE_ADDRESS) {
        blockchain.init();
        console.log('⛓️  Blockchain listeners started');
      } else {
        console.warn('⚠️  Blockchain listeners skipped — missing ALCHEMY_RPC or MARKETPLACE_ADDRESS');
        featureFlags.set('blockchain.enabled', false, 'config');
        featureFlags.set('inrOnlyMode', true, 'config');
      }
    } else {
      console.log('💸 INR-only mode active — blockchain features disabled');
      featureFlags.set('inrOnlyMode', true, 'config');
    }
    
    if (!process.env.POLYGON_RPC_URL && process.env.ALCHEMY_RPC) {
      process.env.POLYGON_RPC_URL = process.env.ALCHEMY_RPC;
      console.log('🔧 POLYGON_RPC_URL set from ALCHEMY_RPC');
    }
    
    if (featureFlags.get('blockchain.chainLogging') && process.env.CHAIN_SIGNER_PRIVATE_KEY && process.env.MARKETPLACE_ADDRESS) {
      try {
        const chainLogger  = require('./services/chainLogger');
        const feeOps       = require('./services/feeOperations');
        const nodeCron     = require('node-cron');
        
        nodeCron.schedule('*/5 * * * *', () =>
          chainLogger.retryPendingLogs().catch(e =>
            console.error('[cron/chainLogger] retryPendingLogs failed:', e.message)
          )
        );
        
        nodeCron.schedule('0 * * * *', () =>
          chainLogger.batchLogPending().catch(e =>
            console.error('[cron/chainLogger] batchLogPending failed:', e.message)
          )
        );
        
        nodeCron.schedule('30 4 * * 1', () =>
          feeOps.sweepPlatformFees().catch(e =>
            console.error('[cron/feeOps] sweepPlatformFees failed:', e.message)
          )
        );
        
        console.log('⛓️  Chain logger crons started');
      } catch (e) {
        console.warn('⚠️  Chain logger crons not started:', e.message);
      }
    }
    
    try {
      const { startEmailWorker } = require('./services/email');
      startEmailWorker();
      console.log('📧 Email queue worker started');
    } catch (e) {
      console.warn('⚠️  Email queue worker not started:', e.message);
    }
  });
  
  module.exports = app;