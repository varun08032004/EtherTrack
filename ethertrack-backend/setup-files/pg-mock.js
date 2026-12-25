// Setup file that runs BEFORE any test files are loaded
// Mocks pg module to prevent pgTypes.getTypeParser is not a function error

console.log('[setup-files/pg-mock.js] Mocking pg module');

// User data store for tracking different users
var userStore = new Map();

function getDefaultUser(id, email) {
  return {
    id: id || '00000000-0000-4000-8000-000000000000',
    email: email || 'test@test.example.com',
    password_hash: '$2b$12$4yF4z9Ehfb8uiMbYtRvHHuLI4SGgMdNGYkDmqaEb96VueboyjwFzG',
    full_name: 'Test User',
    role: 'user',
    email_verified: true,
    is_active: true,
    subscription_plan: 'free',
    subscription_cycle: 'monthly',
    kyc_status: 'verified',
    kyc_verified: new Date().toISOString(),
    inr_balance: '1000000',
    wallet_address: null,
    avatar_url: null,
    subscription_renewal_date: null,
    org_id: null,
    team_role: null,
    is_company_account: false,
    designation: null,
    company_name: null,
    company_gstin: null,
    company_pan: null,
    company_cin: null,
    company_type: null,
    industry_sector: null
  };
}

function getUser(id) {
  if (!userStore.has(id)) {
    userStore.set(id, getDefaultUser(id));
  }
  return userStore.get(id);
}

function updateUserBalance(id, balance) {
  var user = getUser(id);
  user.inr_balance = balance.toString();
  userStore.set(id, user);
}

var mockPoolInstance = {
  connect: jest.fn().mockResolvedValue({
    query: jest.fn().mockImplementation(function(queryText, params) {
      // Handle INSERT ... RETURNING queries
      if (queryText && queryText.includes('RETURNING')) {
        return Promise.resolve({ 
          rows: [{ 
            id: '00000000-0000-4000-8000-000000000000',
            email: params?.[0] || 'test@test.example.com',
            full_name: params?.[2] || 'Test User',
            role: params?.[8] || 'user'
          }], 
          rowCount: 1 
        });
      }
      // Handle SELECT queries for login (WHERE email)
      if (queryText && queryText.includes('FROM users') && queryText.includes('WHERE email')) {
        var email = params?.[0];
        // Fallback: extract email from query text if params is undefined
        if (!email && queryText.includes('@')) {
          var match = queryText.match(/['"]([^'"]+@[^'"]+)['"]/);
          if (match) email = match[1];
        }
        console.log('[pg-mock] LOGIN query email:', email);
        var user = getUser(email || '00000000-0000-4000-8000-000000000000');
        console.log('[pg-mock] LOGIN returning user id:', user.id, 'email:', user.email, 'balance:', user.inr_balance);
        return Promise.resolve({ rows: [user], rowCount: 1 });
      }
      // Handle SELECT queries for login (WHERE email) - connect().query
      if (queryText && queryText.includes('FROM users') && queryText.includes('WHERE email')) {
        var email = params?.[0];
        if (!email && queryText.includes('@')) {
          var match = queryText.match(/['"]([^'"]+@[^'"]+)['"]/);
          if (match) email = match[1];
        }
        console.log('[pg-mock] LOGIN query (connect) email:', email);
        var user = getUser(email || '00000000-0000-4000-8000-000000000000');
        console.log('[pg-mock] LOGIN returning user (connect) id:', user.id, 'email:', user.email, 'balance:', user.inr_balance);
        return Promise.resolve({ rows: [user], rowCount: 1 });
      }
      // Handle SELECT queries for authenticate (WHERE id)
      if (queryText && queryText.includes('FROM users') && (queryText.includes('WHERE id') || queryText.includes('WHERE id::text'))) {
        var userId = params?.[0] || '00000000-0000-4000-8000-000000000000';
        var user = getUser(userId);
        return Promise.resolve({ rows: [user], rowCount: 1 });
      }
      // Handle KYC queries
      if (queryText && queryText.includes('kyc_submissions')) {
        return Promise.resolve({ rows: [], rowCount: 0 });
      }
      // Handle carbon_batches queries
      if (queryText && queryText.includes('carbon_batches')) {
        return Promise.resolve({ rows: [{ id: 'batch-1', token_id: 12345, developer_id: 'seller-id', custody_model: 'pooled' }], rowCount: 1 });
      }
      // Handle credit_ledger_balances
      if (queryText && queryText.includes('credit_ledger_balances')) {
        return Promise.resolve({ rows: [{ balance: 1000, total_retired: 0 }], rowCount: 1 });
      }
      // Handle ledger_listings
      if (queryText && queryText.includes('ledger_listings')) {
        return Promise.resolve({ rows: [{ id: 'listing-1', seller_id: 'seller-id', token_id: 12345, amount_remaining: 500 }], rowCount: 1 });
      }
      // Default response
      return Promise.resolve({ rows: [{ test: 1 }], rowCount: 1 });
    }),
    release: function() {}
  }),
  query: jest.fn().mockImplementation(function(queryText, params) {
    // Handle UPDATE users SET inr_balance
    if (queryText && queryText.includes('UPDATE users') && queryText.includes('inr_balance')) {
      console.log('[pg-mock] UPDATE inr_balance:', { queryText, params });
      var userId = params?.[params.length - 1];
      // Extract balance from query text (e.g., "SET inr_balance = 0")
      var balanceMatch = queryText.match(/inr_balance\s*=\s*([\d.]+)/);
      var balance = balanceMatch ? parseFloat(balanceMatch[1]) : (params?.[0] || 0);
      if (userId) {
        updateUserBalance(userId, balance);
      }
      return Promise.resolve({ rows: [], rowCount: 1 });
    }
    // Handle INSERT ... RETURNING queries
    if (queryText && queryText.includes('RETURNING')) {
      return Promise.resolve({ 
        rows: [{ 
          id: '00000000-0000-4000-8000-000000000000',
          email: params?.[0] || 'test@test.example.com',
          full_name: params?.[2] || 'Test User',
          role: params?.[8] || 'user'
        }], 
        rowCount: 1 
      });
    }
    // Handle SELECT queries for login (WHERE email)
    if (queryText && queryText.includes('FROM users') && queryText.includes('WHERE email')) {
      var user = getUser(params?.[0] || '00000000-0000-4000-8000-000000000000');
      return Promise.resolve({ rows: [user], rowCount: 1 });
    }
    // Handle SELECT queries for authenticate (WHERE id)
    if (queryText && queryText.includes('FROM users') && (queryText.includes('WHERE id') || queryText.includes('WHERE id::text'))) {
      var userId = params?.[0] || '00000000-0000-4000-8000-000000000000';
      console.log('[pg-mock] SELECT user by id:', { queryText, params, userId });
      var user = getUser(userId);
      console.log('[pg-mock] Returning user:', { id: user.id, inr_balance: user.inr_balance });
      return Promise.resolve({ rows: [user], rowCount: 1 });
    }
    // Handle KYC queries
    if (queryText && queryText.includes('kyc_submissions')) {
      return Promise.resolve({ rows: [], rowCount: 0 });
    }
    // Handle carbon_batches queries
    if (queryText && queryText.includes('carbon_batches')) {
      return Promise.resolve({ rows: [{ id: 'batch-1', token_id: 12345, developer_id: 'seller-id', custody_model: 'pooled' }], rowCount: 1 });
    }
    // Handle credit_ledger_balances
    if (queryText && queryText.includes('credit_ledger_balances')) {
      return Promise.resolve({ rows: [{ balance: 1000, total_retired: 0 }], rowCount: 1 });
    }
    // Handle ledger_listings
    if (queryText && queryText.includes('ledger_listings')) {
      return Promise.resolve({ rows: [{ id: 'listing-1', seller_id: 'seller-id', token_id: 12345, amount_remaining: 500 }], rowCount: 1 });
    }
    // Default response
    return Promise.resolve({ rows: [{ test: 1 }], rowCount: 1 });
  }),
  end: jest.fn().mockResolvedValue({}),
  on: function() {},
  totalCount: 10,
  idleCount: 5,
  waitingCount: 0
};

var MockPool = function() {
  Object.assign(this, mockPoolInstance);
};
MockPool.prototype = Object.create(Function.prototype);
MockPool.prototype.constructor = MockPool;

jest.mock('pg', function() {
  return {
    Pool: MockPool,
    Client: function() {
      return {
        query: function() { return Promise.resolve({ rows: [] }); },
        release: function() {}
      };
    },
    types: {
      setTypeParser: function() {},
      getTypeParser: function() {}
    },
    defaults: {},
    default: {
      Pool: MockPool
    }
  };
});

console.log('[setup-files/pg-mock.js] pg module mocked');