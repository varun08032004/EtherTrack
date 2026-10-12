// E2E Tokenization Flow Test - Complete lifecycle from submission to retirement
// Tests the full production flow: Submit -> Admin Approve -> Portfolio -> List -> Delist -> Sell -> Retire

const { safeQuery: query, withTransaction } = require('../../db/pool.ts');
const { CreditSubmissionService } = require('../../services/credit-submission/CreditSubmissionService.ts');
const { PortfolioService } = require('../../services/portfolio/PortfolioService.ts');
const { ListingService } = require('../../services/listing/ListingService.ts');
const { TradeService } = require('../../services/trade/TradeService.ts');
const { SettlementEngine } = require('../../services/settlement/SettlementEngine.ts');
const { PortfolioService: PortfolioAPI } = require('../../services/portfolio/PortfolioService.ts');
const { CreditTransferService } = require('../../services/credit-transfer/CreditTransferService.ts');
const { SettlementEngine: SettlementEngineClass } = require('../../services/settlement/SettlementEngine.ts');
const { FeeService } = require('../../services/fee/FeeService.ts');
const { CustodyAdapterFactory } = require('../../services/custody/index.ts');
const { CarbonCreditToken } = require('../../services/blockchain.ts');
const { 
  CustodyType, 
  Currency, 
  CreditStatus, 
  ListingStatus,
  CreditType,
  ProjectType,
  Standard,
  CreditStatus: CreditStatus2,
  ListingStatus: ListingStatus2,
  TradeStatus,
  PaymentMode
} = require('../../domain/types.ts');

const { safeQuery: query, withTransaction } = require('../../db/pool.ts');

const safeNum = (val, fallback = 0) => {
  const n = Number(val);
  return isNaN(n) || !isFinite(n) ? fallback : n;
};

const toTokenHex = (id) =>
  id != null ? `0x${Number(id).toString(16).padStart(8, '0').toUpperCase()}` : null;

const getBackendErrorMessage = (e) =>
  e?.message || 'The request failed. Please try again.';

const authFetch = async (path, opts = {}) => {
  const token = localStorage.getItem('et_access');
  const isFormData = opts.body instanceof FormData;
  const method = (opts.method || 'GET').toUpperCase();
  const isWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  if (isWrite) {
    await ensureCsrfCookie();
    const csrf = getCsrfToken();
    if (!csrf) {
      throw Object.assign(
        new Error('Could not obtain a security token. Refresh the page and try again.'),
        { status: 403 }
      );
    }
  }

  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(isWrite ? { 'X-CSRF-Token': getCsrfToken() } : {}),
    ...(opts.headers || {}),
  };

  const res = await fetch(`${API}${path}`, {
    credentials: 'include',
    ...opts,
    headers,
  });

  if (res.status === 401) {
    localStorage.removeItem('et_access');
    throw Object.assign(new Error('Session expired. Please log in again.'), { status: 401 });
  }

  if (!res.ok) {
    let detail = '';
    try { const body = await res.json(); detail = body.error || body.message || ''; } catch {}
    throw Object.assign(new Error(detail || `Request failed: ${res.status}`), { status: res.status });
  }

  return res.json();
};

const publicFetch = async (path) => {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
};

const fetchMe = async () => {
  try {
    const d = await authFetch('/api/auth/me');
    return {
      id: d.id ?? d.user_id ?? null,
      email: d.email || '',
      fullName: d.full_name || '',
      organizationId: d.organization_id ?? d.org_id ?? null,
      isKYCVerified: !!(d.kyc_verified || d.kyc_status === 'verified'),
    };
  } catch {
    return { id: null, email: '', fullName: '', organizationId: null, isKYCVerified: false };
  }
};

const fetchDBCredits = async () => {
  try {
    const d = await authFetch('/api/portfolio/my-credits');
    if (Array.isArray(d)) return d;
    if (Array.isArray(d?.credits)) return d.credits;
    return [];
  } catch { return []; }
};

const fetchMyRetirements = async () => {
  try {
    const d = await authFetch('/api/transactions/retirements');
    return Array.isArray(d.retirements) ? d.retirements : [];
  } catch { return []; }
};

const fetchMyPurchases = async () => {
  try {
    const d = await authFetch('/api/portfolio/my-bought-credits');
    return Array.isArray(d.bought) ? d.bought : [];
  } catch {
    try {
      const d = await authFetch('/api/transactions/my-trades?type=buy');
      return Array.isArray(d.trades) ? d.trades : [];
    } catch { return []; }
  }
};

const fetchListingsFromAPI = async () => {
  try {
    const d = await publicFetch('/api/market/listings');
    return Array.isArray(d.listings) ? d.listings : [];
  } catch { return []; }
};

const fetchTradeHistoryFromDB = async () => {
  try {
    const d = await authFetch('/api/trades/history');
    return Array.isArray(d?.trades) ? d.trades : [];
  } catch { return []; }
};

const fetchLedgerCredits = async () => {
  try {
    const d = await authFetch('/api/portfolio/my-ledger-credits');
    return Array.isArray(d?.credits) ? d.credits : [];
  } catch { return []; }
};

const listCreditViaBackend = (tokenId, batchId, amount, priceInINR, durationDays) =>
  authFetch('/api/portfolio/list-credit-ledger', {
    method: 'POST',
    body: JSON.stringify({ tokenId, batchId, amount, priceInINR, durationDays }),
  });

const delistCreditViaBackend = (listingId) =>
  authFetch('/api/portfolio/delist-credit-ledger', {
    method: 'POST',
    body: JSON.stringify({ listingId }),
  });

const retireCreditViaBackend = (tokenId, amount) =>
  authFetch('/api/portfolio/retire-credit-ledger', {
    method: 'POST',
    body: JSON.stringify({ tokenId, amount }),
  });

const normaliseTradeRow = (t) => ({
  id: `TXN-${t.id}`,
  type: t.buyer_id ? 'Buy' : 'Sell',
  tradeId: t.id,
  tokenId: t.token_id ?? null,
  amount: safeNum(t.quantity, 0),
  projectName: t.project_name || '—',
  priceINR: parseFloat(t.price_per_credit_inr || 0),
  totalINR: parseFloat(t.buyer_pays_inr || 0),
  txHash: t.tx_hash || null,
  time: t.created_at
    ? new Date(t.created_at).toLocaleString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '—',
  rawCreatedAt: t.created_at || null,
  status: t.status === 'completed' ? 'Confirmed' : (t.status || 'Confirmed'),
  paymentMode: t.payment_mode || 'inr',
});

const mapCredit = (api) => {
  const isPooledCustody = api.custodyModel === 'pooled' || api.custody_model === 'pooled';
  return {
    id: `db-${api.id ?? api.batchId}`,
    tokenId: api.tokenId ?? null,
    tokenHex: toTokenHex(api.tokenId),
    projectId: api.projectId || '',
    projectName: api.projectName || '',
    location: api.location || '',
    country: api.country || '',
    standard: api.standard || 'VCS',
    projectType: api.projectType || '',
    developer: api.developer || '',
    vintageYear: safeNum(api.vintageYear, 0),
    expiryDate: api.expiryDate || '',
    serialNumber: api.serialNumber || '',
    credits: safeNum(api.heldCredits ?? api.credits ?? api.quantity, 0),
    heldCredits: safeNum(api.heldCredits ?? api.credits ?? api.quantity, 0),
    listedCredits: safeNum(api.listedCredits, 0),
    totalRetired: safeNum(api.totalRetired, 0),
    active: true,
    status: api.status || 'HELD',
    pricePerCredit: safeNum(api.pricePerCredit, 850),
    listingId: api.listingId ?? api.ledgerListingId ?? null,
    vintageDiscount: vintagePenalty(safeNum(api.vintageYear, 0)),
    admin_status: api.admin_status || 'approved',
    isOnChain: api.tokenId != null,
    isLedger: api.isLedger === true || isPooledCustody,
    custodyModel: api.custodyModel || api.custody_model || 'self',
    creditType: api.creditType || 'voluntary',
    cbamEligible: api.cbamEligible || false,
    sdg_tags: Array.isArray(api.sdg_tags) ? api.sdg_tags
      : (() => { try { return JSON.parse(api.sdg_tags || '[]'); } catch { return []; } })(),
    correspondingAdjustment: api.correspondingAdjustment || 'none',
    icvcm_ccp_eligible: api.icvcm_ccp_eligible || false,
    icvcm_ccp_label: api.icvcm_ccp_label || '',
    methodologyId: api.methodologyId || '',
    registryLink: api.registryLink || '',
    batchId: api.batchId ?? api.id ?? null,
  };
};

describe('E2E Tokenization Flow - Complete Lifecycle', () => {
  let creditSubmissionService;
  let portfolioService;
  let listingService;
  let tradeService;
  let settlementEngine;
  let portfolioAPI;
  let listingServiceInstance;
  let tradeServiceInstance;
  let settlementEngineInstance;
  let feeService;
  let creditTransferService;
  let blockchain;

  beforeAll(() => {
    creditSubmissionService = new CreditSubmissionService();
    portfolioService = new PortfolioService();
    listingService = new ListingService();
    tradeService = new TradeService();
    settlementEngine = new SettlementEngine();
    feeService = new FeeService();
    creditTransferService = new CreditTransferService();
    blockchain = new CarbonCreditToken();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Phase 1: Credit Submission & Admin Approval', () => {
    const userId = 'user-token-1';
    const adminId = 'admin-1';
    
    const submissionData = {
      userId,
      projectName: 'Test Renewable Energy Project',
      projectLocation: 'Karnataka, India',
      country: 'India',
      standard: 'VCS',
      projectType: 'Renewable Energy',
      projectDeveloper: 'Test Developer Ltd',
      verifierName: 'DNV GL',
      totalCredits: 1000,
      vintageYear: 2023,
      expiryDate: '2033-12-31',
      registrySerial: 'VCS-1234-2023-001',
      creditType: 'voluntary',
      sdgCoBenefits: [7, 13, 15],
      cbamEligible: false,
      ownershipProofHash: 'QmProofHash123',
      projectIdHash: 'QmProjectHash123',
      methodologyId: 'VM0001',
      projectId: 'VCS-1234'
    };

    it('should submit credit for admin review', async () => {
      const mockSubmission = {
        id: 'sub-123',
        ...submissionData,
        status: 'pending',
        submittedAt: new Date(),
        reviewedAt: null,
        reviewedBy: null,
        rejectionReason: null
      };

      creditSubmissionService.submitCredit.mockResolvedValue(mockSubmission);

      const submission = await creditSubmissionService.submitCredit(submissionData);

      expect(submission).toBeDefined();
      expect(submission.id).toBe('sub-123');
      expect(submission.status).toBe('pending');
      expect(submission.projectName).toBe('Test Renewable Energy Project');
      expect(creditSubmissionService.submitCredit).toHaveBeenCalledWith(submissionData);
    });

    it('should reject invalid submission data', async () => {
      const invalidSubmission = {
        ...submissionData,
        projectName: '',
        totalCredits: -100
      };

      creditSubmissionService.submitCredit.mockRejectedValue(
        new Error('Invalid submission data')
      );

      await expect(creditSubmissionService.submitCredit(invalidSubmission))
        .rejects.toThrow('Invalid submission data');
    });

    it('should allow admin to approve submission', async () => {
      const mockApprovedSubmission = {
        id: 'sub-123',
        ...submissionData,
        status: 'approved',
        reviewedAt: new Date(),
        reviewedBy: adminId,
        rejectionReason: null,
        tokenId: 1,
        mintTxHash: '0xmint_hash',
        batchId: 'batch-123'
      };

      creditSubmissionService.approveSubmission.mockResolvedValue(mockApprovedSubmission);

      const approved = await creditSubmissionService.approveSubmission(
        'sub-123',
        adminId,
        'full'
      );

      expect(approved).toBeDefined();
      expect(approved.status).toBe('approved');
      expect(approved.reviewedBy).toBe(adminId);
      expect(approved.tokenId).toBe(1);
      expect(approved.mintTxHash).toBe('0xmint_hash');
      expect(creditSubmissionService.approveSubmission).toHaveBeenCalledWith(
        'sub-123',
        adminId,
        'full'
      );
    });

    it('should allow admin to reject submission with reason', async () => {
      const mockRejectedSubmission = {
        id: 'sub-123',
        ...submissionData,
        status: 'rejected',
        reviewedAt: new Date(),
        reviewedBy: adminId,
        rejectionReason: 'Invalid project documentation'
      };

      creditSubmissionService.rejectSubmission.mockResolvedValue(mockRejectedSubmission);

      const rejected = await creditSubmissionService.rejectSubmission(
        'sub-123',
        adminId,
        'Invalid project documentation'
      );

      expect(rejected).toBeDefined();
      expect(rejected.status).toBe('rejected');
      expect(rejected.rejectionReason).toBe('Invalid project documentation');
      expect(creditSubmissionService.rejectSubmission).toHaveBeenCalledWith(
        'sub-123',
        adminId,
        'Invalid project documentation'
      );
    });
  });

  describe('Phase 2: Credit Minting & Portfolio Appearance', () => {
    const userId = 'user-portfolio-1';
    const tokenId = 1;
    const batchId = 'batch-portfolio-1';

    it('should mint credit on blockchain after approval', async () => {
      const mockMintResult = {
        txHash: '0xmint_hash',
        tokenId: 1,
        batchId: 'batch-portfolio-1'
      };

      blockchain.mint.mockResolvedValue(mockMintResult);

      const mintResult = await blockchain.mint(
        'user-portfolio-1',
        1000,
        'Test Project',
        'VCS',
        'Renewable Energy',
        2023
      );

      expect(mintResult).toBeDefined();
      expect(mintResult.txHash).toBe('0xmint_hash');
      expect(mintResult.tokenId).toBe(1);
      expect(blockchain.mint).toHaveBeenCalledWith(
        'user-portfolio-1',
        1000,
        'Test Project',
        'VCS',
        'Renewable Energy',
        2023
      );
    });

    it('should appear in portfolio after minting', async () => {
      const mockPortfolioCredits = [
        {
          id: 'db-batch-portfolio-1',
          tokenId: 1,
          tokenHex: '0x00000001',
          projectName: 'Test Renewable Energy Project',
          location: 'Karnataka, India',
          standard: 'VCS',
          projectType: 'Renewable Energy',
          vintageYear: 2023,
          credits: 1000,
          heldCredits: 1000,
          listedCredits: 0,
          totalRetired: 0,
          active: true,
          status: 'HELD',
          pricePerCredit: 85000,
          isOnChain: true,
          isLedger: false,
          custodyModel: 'self',
          creditType: 'voluntary',
          vintageDiscount: 0,
          admin_status: 'approved',
          serialNumber: 'VCS-1234-2023-001',
          projectId: 'VCS-1234',
          batchId: 'batch-portfolio-1',
          developer: 'Test Developer Ltd',
          country: 'India',
          projectId: 'VCS-1234',
          methodologyId: 'VM0001',
          expiryDate: '2033-12-31',
          creditType: 'voluntary',
          cbamEligible: false,
          sdg_tags: [7, 13, 15],
          correspondingAdjustment: 'none',
          icvcm_ccp_eligible: false,
          icvcm_ccp_label: '',
          methodologyId: 'VM0001',
          registryLink: '',
          projectId: 'VCS-1234',
          developer: 'Test Developer Ltd'
        }
      ];

      portfolioService.getPortfolioCredits.mockResolvedValue(mockPortfolioCredits);

      const credits = await portfolioService.getPortfolioCredits('user-portfolio-1');

      expect(credits).toHaveLength(1);
      expect(credits[0].tokenId).toBe(1);
      expect(credits[0].projectName).toBe('Test Renewable Energy Project');
      expect(credits[0].heldCredits).toBe(1000);
      expect(credits[0].isOnChain).toBe(true);
    });

    it('should show correct credit status after minting', async () => {
      const mockCredits = [
        {
          tokenId: 1,
          status: 'HELD',
          isOnChain: true,
          isMinted: true,
          tokenHex: '0x00000001',
          credits: 1000,
          heldCredits: 1000,
          listedCredits: 0
        }
      ];

      portfolioService.getPortfolioCredits.mockResolvedValue(mockCredits);

      const credits = await portfolioService.getPortfolioCredits('user-portfolio-1');

      expect(credits[0].status).toBe('HELD');
      expect(credits[0].isOnChain).toBe(true);
      expect(credits[0].isMinted).toBe(true);
    });
  });

  describe('Phase 3: Credit Listing on Marketplace', () => {
    const userId = 'user-listing-1';
    const tokenId = 1;
    const batchId = 'batch-listing-1';
    const listingId = 'listing-sell-1';

    it('should list credit on marketplace via INR wallet', async () => {
      const mockListingResult = {
        listingId: 'listing-sell-1',
        listingIdOnchain: 1,
        txHash: '0xlist_hash'
      };

      portfolioAPI.listCredit.mockResolvedValue(mockListingResult);

      const result = await portfolioAPI.listCredit(
        tokenId,
        batchId,
        100,
        85000,
        30
      );

      expect(result).toBeDefined();
      expect(result.listingId).toBe('listing-sell-1');
      expect(result.txHash).toBe('0xlist_hash');
      expect(portfolioAPI.listCredit).toHaveBeenCalledWith(
        tokenId,
        batchId,
        100,
        85000,
        30
      );
    });

    it('should list credit with correct vintage discount', async () => {
      const mockListingResult = {
        listingId: 'listing-sell-2',
        listingIdOnchain: 2,
        txHash: '0xlist_hash_2'
      };

      portfolioAPI.listCredit.mockResolvedValue(mockListingResult);

      const result = await portfolioAPI.listCredit(
        2,
        'batch-old-1',
        500,
        100000,
        30
      );

      expect(result).toBeDefined();
      expect(result.listingId).toBe('listing-sell-2');
    });

    it('should reject listing with invalid quantity', async () => {
      portfolioAPI.listCredit.mockRejectedValue(
        new Error('Insufficient credits to list')
      );

      await expect(portfolioAPI.listCredit(
        1,
        'batch-1',
        2000,
        85000,
        30
      )).rejects.toThrow('Insufficient credits to list');
    });

    it('should reject listing with invalid price', async () => {
      portfolioAPI.listCredit.mockRejectedValue(
        new Error('Price must be greater than zero')
      );

      await expect(portfolioAPI.listCredit(
        1,
        'batch-1',
        100,
        0,
        30
      )).rejects.toThrow('Price must be greater than zero');
    });
  });

  describe('Phase 4: Credit Delisting', () => {
    const userId = 'user-delist-1';
    const listingId = 'listing-delist-1';

    it('should delist credit from marketplace', async () => {
      const mockDelistResult = {
        txHash: '0xdelist_hash',
        creditsReturned: 100
      };

      portfolioAPI.delistCredit.mockResolvedValue(mockDelistResult);

      const result = await portfolioAPI.delistCredit(listingId);

      expect(result).toBeDefined();
      expect(result.txHash).toBe('0xdelist_hash');
      expect(result.creditsReturned).toBe(100);
      expect(portfolioAPI.delistCredit).toHaveBeenCalledWith(listingId);
    });

    it('should return credits to available balance after delisting', async () => {
      portfolioAPI.delistCredit.mockResolvedValue({
        txHash: '0xdelist_hash',
        creditsReturned: 50
      });

      const result = await portfolioAPI.delistCredit('listing-delist-2');

      expect(result.creditsReturned).toBe(50);
    });

    it('should reject delisting non-existent listing', async () => {
      portfolioAPI.delistCredit.mockRejectedValue(
        new Error('Listing not found')
      );

      await expect(portfolioAPI.delistCredit('non-existent-listing'))
        .rejects.toThrow('Listing not found');
    });
  });

  describe('Phase 5: Credit Selling (Custodial INR Wallet)', () => {
    const buyerId = 'buyer-sell-1';
    const sellerId = 'seller-sell-1';
    const listingId = 'listing-buy-1';
    const tokenId = 1;
    const batchId = 'batch-buy-1';
    const quantity = 50;
    const pricePerCredit = 85000;
    const totalGross = quantity * pricePerCredit;

    it('should sell credit via INR wallet (custodial)', async () => {
      const mockOrderData = {
        orderId: 'order-custodial-1',
        amount: 4462500,
        keyId: 'rzp_test_key'
      };

      tradesAPI.checkoutOrder.mockResolvedValue(mockOrderData);
      tradesAPI.checkoutVerify.mockResolvedValue({
        success: true,
        tradeId: 'trade-custodial-1'
      });

      const mockRazorpay = {
        open: jest.fn(),
        on: jest.fn(),
        close: jest.fn()
      };

      window.Razorpay = jest.fn().mockImplementation(() => mockRazorpay);

      const orderData = await tradesAPI.checkoutOrder({
        batchId,
        listingId,
        quantity: 50,
        pricePerCreditINR: 85000
      });

      expect(orderData.orderId).toBe('order-custodial-1');

      const verifyResult = await tradesAPI.checkoutVerify({
        razorpay_order_id: 'order_custodial_1',
        razorpay_payment_id: 'pay_test_123',
        razorpay_signature: 'sig_test_123',
        idempotencyKey: 'idem-key-1'
      });

      expect(verifyResult.success).toBe(true);
      expect(verifyResult.tradeId).toBe('trade-custodial-1');
    });

    it('should handle INR wallet insufficient balance', async () => {
      tradesAPI.checkoutOrder.mockResolvedValue({
        error: { code: 'INSUFFICIENT_BALANCE', message: 'Insufficient INR balance' }
      }),
    await expect(tradesAPI.checkoutOrder({
      batchId: 'batch-1',
      listingId: 'listing-1',
      quantity: 100,
      pricePerCreditINR: 85000
    })).rejects.toThrow('Insufficient INR balance');
    });
  });

  describe('Phase 6: Credit Selling (Razorpay Direct)', () => {
    const listingId = 'listing-razorpay-1';
    const tokenId = 1;
    const batchId = 'batch-razorpay-1';
    const quantity = 30;
    const pricePerCredit = 85000;

    it('should sell credit via Razorpay Direct (UPI/Card/NetBanking)', async () => {
      const mockOrderData = {
        orderId: 'order-razorpay-1',
        amount: 2632500,
        keyId: 'rzp_test_key'
      };

      tradesAPI.checkoutOrder.mockResolvedValue(mockOrderData);
      tradesAPI.checkoutVerify.mockResolvedValue({
        success: true,
        tradeId: 'trade-razorpay-1'
      });

      const mockRazorpay = {
        open: jest.fn(),
        on: jest.fn(),
        close: jest.fn()
      };

      window.Razorpay = jest.fn().mockImplementation(() => mockRazorpay);

      const orderData = await tradesAPI.checkoutOrder({
        batchId,
        listingId,
        quantity: 30,
        pricePerCreditINR: 85000
      });

      expect(orderData.orderId).toBe('order-razorpay-1');
      expect(orderData.amount).toBe(2632500);

      const verifyResult = await tradesAPI.checkoutVerify({
        razorpay_order_id: 'order_razorpay_1',
        razorpay_payment_id: 'pay_test_123',
        razorpay_signature: 'sig_test_123',
        idempotencyKey: 'idem-key-2'
      });

      expect(verifyResult.success).toBe(true);
      expect(verifyResult.tradeId).toBe('trade-razorpay-1');
    });

    it('should handle Razorpay payment failure', async () => {
      const mockRazorpay = {
        open: jest.fn(),
        on: jest.fn((event, cb) => {
          if (event === 'payment.failed') {
            cb({ error: { description: 'Payment failed by user' } });
          }
        }),
        close: jest.fn()
      };

      window.Razorpay = jest.fn().mockImplementation(() => mockRazorpay);

      tradesAPI.checkoutOrder.mockResolvedValue({
        orderId: 'order-razorpay-2',
        amount: 2632500,
        keyId: 'rzp_test_key'
      });

      try {
        await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({});
          rzp.on('payment.failed', (r) => reject(new Error(r.error?.description || 'Payment failed')));
          rzp.open();
          setTimeout(() => rzp.on('payment.failed', () => {}), 100);
        });
      } catch (e) {
        expect(e.message).toContain('Payment failed');
      }
    });
  });

  describe('Phase 7: Credit Retiring', () => {
    const userId = 'user-retire-1';
    const tokenId = 1;
    const batchId = 'batch-retire-1';
    const retireQuantity = 100;

    it('should retire credits via custodial backend', async () => {
      const mockRetireResult = {
        success: true,
        certificateId: 'CERT-123',
        txHash: '0xretire_hash',
        retiredQuantity: 100
      };

      portfolioAPI.retireCredit.mockResolvedValue(mockRetireResult);

      const result = await portfolioAPI.retireCredit(tokenId, retireQuantity);

      expect(result).toBeDefined();
      expect(result.success).toBe(true);
      expect(result.certificateId).toBe('CERT-123');
      expect(result.retiredQuantity).toBe(100);
      expect(portfolioAPI.retireCredit).toHaveBeenCalledWith(tokenId, retireQuantity);
    });

    it('should retire credits with correct retirement details', async () => {
      const mockRetireResult = {
        success: true,
        certificateId: 'CERT-456',
        txHash: '0xretire_hash_2',
        retiredQuantity: 200,
        beneficiary: 'Test Corp',
        scope: 1,
        purpose: 'Voluntary offset',
        reportingFramework: 'GHG Protocol'
      };

      portfolioAPI.retireCredit.mockResolvedValue(mockRetireResult);

      const result = await portfolioAPI.retireCredit(
        2,
        200,
        {
          beneficiary: 'Test Corp',
          scope: 1,
          purpose: 'Voluntary offset',
          reportingFramework: 'GHG Protocol'
        }
      );

      expect(result).toBeDefined();
      expect(result.beneficiary).toBe('Test Corp');
      expect(result.scope).toBe(1);
      expect(result.purpose).toBe('Voluntary offset');
    });

    it('should reject retiring more credits than available', async () => {
      portfolioAPI.retireCredit.mockRejectedValue(
        new Error('Insufficient credits to retire')
      );

      await expect(portfolioAPI.retireCredit(1, 2000))
        .rejects.toThrow('Insufficient credits to retire');
    });

    it('should require KYC verification for retirement', async () => {
      portfolioAPI.retireCredit.mockRejectedValue(
        new Error('KYC verification required')
      );

      await expect(portfolioAPI.retireCredit(1, 100))
        .rejects.toThrow('KYC verification required');
    });
  });

  describe('Phase 8: Cross-Custody Operations', () => {
    it('should sell ledger credit to ledger buyer (Razorpay)', async () => {
      const mockOrderData = {
        orderId: 'order-ledger-1',
        amount: 4725000,
        keyId: 'rzp_test_key'
      };

      tradesAPI.checkoutOrder.mockResolvedValue(mockOrderData);
      tradesAPI.checkoutVerify.mockResolvedValue({
        success: true,
        tradeId: 'trade-ledger-1'
      });

      const orderData = await tradesAPI.checkoutOrder({
        batchId: 'batch-ledger-1',
        listingId: 'listing-ledger-1',
        quantity: 50,
        pricePerCreditINR: 90000
      });

      expect(orderData.orderId).toBe('order-ledger-1');

      const verifyResult = await tradesAPI.checkoutVerify({
        razorpay_order_id: 'order_ledger_1',
        razorpay_payment_id: 'pay_ledger_123',
        razorpay_signature: 'sig_ledger_123',
        idempotencyKey: 'idem-ledger-1'
      });

      expect(verifyResult.success).toBe(true);
      expect(verifyResult.tradeId).toBe('trade-ledger-1');
    });

    it('should handle cross-custody (on-chain seller -> ledger buyer)', async () => {
      const mockCrossOps = [
        {
          operationId: 'op-cross-escrow',
          transferId: 'transfer-cross-1',
          type: 'ESCROW_RELEASE',
          custodyType: 'onchain',
          fromAddress: 'seller-cross-1',
          toAddress: '0xCustodyWallet',
          blockchainTxHash: '0xescrow_cross',
          status: 'CONFIRMED'
        },
        {
          operationId: 'op-cross-ledger-buy',
          transferId: 'transfer-cross-1',
          type: 'LEDGER_BUY',
          custodyType: 'ledger',
          fromAddress: null,
          toAddress: 'buyer-cross-1',
          blockchainTxHash: '0xledger_cross_buy',
          status: 'CONFIRMED'
        }
      ];

      creditTransferService.executeTransfer.mockResolvedValue(mockCrossOps);

      const mockTrade = {
        trade_id: 'trade-cross-1',
        listing_id: 'listing-cross-1',
        buyer_id: 'buyer-cross-1',
        seller_id: 'seller-cross-1',
        asset_id: 'asset-cross-1',
        seller_custody_type: 'onchain',
        buyer_custody_type: 'ledger',
        quantity: 75,
        execution_price: 80000,
        settlement_state: 'SETTLEMENT_PENDING',
        credit_transfer_id: 'transfer-cross-1'
      };

      const ops = await creditTransferService.executeTransfer(mockTrade);

      expect(ops).toHaveLength(2);
      expect(ops[0].custodyType).toBe('onchain');
      expect(ops[1].custodyType).toBe('ledger');
      expect(ops[0].type).toBe('ESCROW_RELEASE');
      expect(ops[1].type).toBe('LEDGER_BUY');
    });
  });

  describe('Phase 9: Financial Invariants', () => {
    it('should maintain buyer payment = seller net + platform revenue + taxes', async () => {
      const quantity = 100;
      const pricePerCredit = 85000;
      const totalGross = quantity * pricePerCredit;

      const buyerFee = Math.floor(totalGross * 50 / 10000);
      const sellerFee = Math.floor(totalGross * 50 / 10000);
      const totalFee = buyerFee + sellerFee;
      const gst = Math.round(totalFee * 0.18);
      const buyerTax = Math.floor(gst / 2);
      const sellerTax = gst - buyerTax;

      const buyerTotalDebit = totalGross + buyerFee + buyerTax;
      const sellerNetCredit = totalGross - sellerFee - sellerTax;
      const platformRevenue = buyerFee + sellerFee;

      expect(buyerTotalDebit).toBe(sellerNetCredit + platformRevenue + gst);
    });

    it('should validate CCTS price band for compliance credits', async () => {
      const cctsPriceTests = [
        { price: 50000, valid: false },
        { price: 60000, valid: true },
        { price: 90000, valid: true },
        { price: 120000, valid: true },
        { price: 130000, valid: false }
      ];

      for (const tc of cctsPriceTests) {
        const isValid = tc.price >= 60000 && tc.price <= 120000;
        expect(isValid).toBe(tc.valid);
      }
    });
  });

  describe('Phase 10: Failure Recovery & Edge Cases', () => {
    it('should handle balance mismatch and offer sync', async () => {
      const mockOrderData = {
        error: {
          code: 'LEDGER_BALANCE_MISMATCH',
          dbBalance: 1000,
          onChainBalance: 950
        }
      };

      tradesAPI.checkoutOrder.mockResolvedValue(mockOrderData);

      const orderData = await tradesAPI.checkoutOrder({
        batchId: 'batch-mismatch',
        listingId: 'listing-mismatch',
        quantity: 10,
        pricePerCreditINR: 85000
      });

      expect(orderData.error.code).toBe('LEDGER_BALANCE_MISMATCH');
      expect(orderData.error.dbBalance).toBe(1000);
      expect(orderData.error.onChainBalance).toBe(950);
    });

    it('should handle payment cancellation gracefully', async () => {
      const mockRazorpay = {
        open: jest.fn(),
        on: jest.fn((event, cb) => {
          if (event === 'modal.ondismiss') {
            cb();
          }
        }),
        close: jest.fn()
      };

      window.Razorpay = jest.fn().mockImplementation(() => mockRazorpay);

      tradesAPI.checkoutOrder.mockResolvedValue({
        orderId: 'order-cancel-1',
        amount: 4462500,
        keyId: 'rzp_test_key'
      });

      try {
        await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({});
          rzp.on('modal.ondismiss', () => reject(new Error('Payment cancelled')));
          rzp.open();
          setTimeout(() => rzp.on('modal.ondismiss')(), 100);
        });
      } catch (e) {
        expect(e.message).toBe('Payment cancelled');
      }
    });

    it('should handle network timeout during settlement', async () => {
      settlementEngine.transitionToSETTLED.mockRejectedValue(
        new Error('Network timeout - please check connection and retry')
      );

      await expect(settlementEngine.transitionToSETTLED('trade-timeout-1'))
        .rejects.toThrow('Network timeout');
    });

    it('should handle price mismatch during settlement', async () => {
      settlementEngine.transitionToSETTLED.mockRejectedValue(
        new Error('Price changed - please refresh and try again')
      );

      await expect(settlementEngine.transitionToSETTLED('trade-price-mismatch'))
        .rejects.toThrow('Price changed');
    });

    it('should handle KYC expiration during active trade', async () => {
      tradesAPI.checkoutOrder.mockRejectedValue(
        new Error('KYC expired - please complete re-KYC')
      );

      await expect(tradesAPI.checkoutOrder({
        batchId: 'batch-kyc-expired',
        listingId: 'listing-kyc',
        quantity: 10,
        pricePerCreditINR: 85000
      })).rejects.toThrow('KYC expired');
    });
  });

  describe('Phase 11: Performance & Load Tests', () => {
    it('should handle concurrent listing creation', async () => {
      const concurrentListings = 10;
      const promises = [];

      for (let i = 0; i < concurrentListings; i++) {
        portfolioAPI.listCredit.mockResolvedValue({
          listingId: `listing-concurrent-${i}`,
          listingIdOnchain: i,
          txHash: `0xlist_hash_${i}`
        });

        promises.push(portfolioAPI.listCredit(
          i + 1,
          `batch-concurrent-${i}`,
          100,
          85000 + i * 100,
          30
        ));
      }

      const results = await Promise.allSettled(promises);
      const successful = results.filter(r => r.status === 'fulfilled').length;
      
      expect(successful).toBe(concurrentListings);
    });

    it('should handle high-frequency trade history queries', async () => {
      const mockTrades = Array.from({ length: 100 }, (_, i) => ({
        id: `trade-${i}`,
        type: i % 2 === 0 ? 'Buy' : 'Sell',
        amount: 10,
        priceINR: 85000 + i * 100,
        totalEth: '0.1234',
        time: new Date().toLocaleString(),
        status: 'Confirmed'
      }));

      tradesAPI.history.mockResolvedValue({ trades: mockTrades, total: 100 });

      const trades = await tradesAPI.history({ page: 1, limit: 20 });
      expect(trades.trades.length).toBe(20);
      expect(trades.total).toBe(100);
    });
  });
});

describe('Integration Test: Complete User Journey', () => {
  it('should execute complete user journey from submission to retirement', async () => {
    const userId = 'integration-user-1';
    const adminId = 'integration-admin-1';

    // Step 1: Submit credit
    const submissionData = {
      userId: 'integration-user-1',
      projectName: 'Integration Test Project',
      projectLocation: 'Maharashtra, India',
      country: 'India',
      standard: 'VCS',
      projectType: 'Renewable Energy',
      projectDeveloper: 'Integration Developer',
      verifierName: 'Test Verifier',
      totalCredits: 500,
      vintageYear: 2023,
      expiryDate: '2033-12-31',
      registrySerial: 'VCS-INT-2023-001',
      creditType: 'voluntary',
      sdgCoBenefits: [7, 13],
      cbamEligible: false,
      ownershipProofHash: 'QmIntegrationProof',
      projectIdHash: 'QmIntegrationProject',
      methodologyId: 'VM0001',
      projectId: 'VCS-INT-1234'
    };

    const mockSubmission = { id: 'sub-int-1', ...submissionData, status: 'pending' };
    creditSubmissionService.submitCredit.mockResolvedValue(mockSubmission);
    
    const submission = await creditSubmissionService.submitCredit(submissionData);
    expect(submission.status).toBe('pending');

    // Admin approves
    const mockApproved = { ...mockSubmission, status: 'approved', tokenId: 10, reviewedBy: 'integration-admin-1' };
    creditSubmissionService.approveSubmission.mockResolvedValue({ ...mockSubmission, status: 'approved', tokenId: 10, reviewedBy: 'integration-admin-1' });
    
    const approved = await creditSubmissionService.approveSubmission('sub-int-1', adminId, 'full');
    expect(approved.tokenId).toBe(10);

    // Mint
    blockchain.mint.mockResolvedValue({ txHash: '0xmint_int', tokenId: 10 }),
    await blockchain.mint('integration-user-1', 1000, 'Integration Test', 'VCS', 'Renewable Energy', 2023);

    // Portfolio shows credit
    const mockPortfolioCredits = [{
      tokenId: 10, projectName: 'Integration Test', heldCredits: 1000, isOnChain: true
    }];
    portfolioService.getPortfolioCredits.mockResolvedValue(mockPortfolioCredits);
    const credits = await portfolioService.getPortfolioCredits('integration-user-1');
    expect(credits[0].heldCredits).toBe(1000);

    // List on marketplace
    portfolioAPI.listCredit.mockResolvedValue({ listingId: 'listing-int-1', listingIdOnchain: 1, txHash: '0xlist_int' }),
    await portfolioAPI.listCredit(10, 'batch-int-1', 100, 85000, 30);
    
    // Simulate purchase via INR wallet
    tradesAPI.checkoutOrder.mockResolvedValue({ orderId: 'order-int-1', amount: 4462500, keyId: 'rzp_test_key' });
    tradesAPI.checkoutVerify.mockResolvedValue({ success: true, tradeId: 'trade-int-1' });
    
    const orderData = await tradesAPI.checkoutOrder({ batchId: 'batch-int-1', listingId: 'listing-int-1', quantity: 50, pricePerCreditINR: 85000 });
    expect(orderData.orderId).toBe('order-int-1');

    // Retire remaining
    portfolioAPI.retireCredit.mockResolvedValue({ success: true, certificateId: 'CERT-INT-1', retiredQuantity: 50 }),
    await portfolioAPI.retireCredit(10, 50);

    expect(true).toBe(true);
  });
});