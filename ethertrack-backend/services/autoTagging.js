// services/autoTagging.js
// Automatic tag generation for support tickets based on content analysis

const natural = require('natural');

const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;

// Domain-specific tag mappings
const TAG_PATTERNS = {
  // Technical issues
  'wallet': ['wallet', 'metamask', 'metamask', 'ethereum', 'eth', 'gas', 'nonce', 'transaction', 'tx', 'blockchain', 'chain', 'rpc', 'network', 'sepolia', 'mainnet', 'testnet', 'connect', 'disconnect', 'sign', 'signature', 'address', 'account'],
  'kyc': ['kyc', 'verification', 'verify', 'document', 'identity', 'aadhaar', 'pan', 'passport', 'driving', 'license', 'voter', 'id', 'selfie', 'photo', 'reject', 'rejected', 'pending', 'approved', 'expiry', 'expired', 'resubmit'],
  'billing': ['billing', 'payment', 'refund', 'charge', 'invoice', 'invoice', 'subscription', 'plan', 'pricing', 'price', 'cost', 'fee', 'gst', 'tax', 'razorpay', 'upi', 'netbanking', 'deposit', 'withdrawal', 'withdraw', 'add fund', 'topup', 'top up'],
  'trading': ['trade', 'buy', 'sell', 'market', 'listing', 'list', 'order', 'bid', 'ask', 'price', 'credit', 'credit', 'carbon', 'retire', 'retirement', 'mint', 'token', 'nft'],
  'wallet_balance': ['balance', 'fund', 'funds', 'inr', 'rupee', 'eth balance', 'ethereum balance', 'available', 'locked', 'escrow'],
  'technical': ['error', 'bug', 'issue', 'problem', 'fail', 'failed', 'crash', 'slow', 'slow', 'lag', 'timeout', 'hang', 'freeze', 'broken', 'not working', 'doesn\'t work', 'not working', 'can\'t', 'cannot', 'unable', 'stuck'],
  'account': ['account', 'login', 'signin', 'sign in', 'password', 'otp', 'email', 'register', 'signup', 'sign up', '2fa', 'two factor', 'authentication', 'verify', 'session', 'logout', 'disable', 'suspend', 'ban'],
  'kyc': ['kyc', 'verification', 'verify', 'document', 'identity', 'aadhaar', 'pan', 'passport', 'driving', 'license', 'voter', 'id', 'selfie', 'photo', 'reject', 'rejected', 'pending', 'approved', 'expiry', 'expired', 'resubmit'],
  'compliance': ['compliance', 'regulatory', 'audit', 'auditor', 'bsr', 'ghg', 'emission', 'scope', 'carbon footprint', 'report', 'reporting', 'cdp', 'tcfd', 'ghg protocol', 'iso', 'sebi', 'rbi'],
  'corporate': ['corporate', 'enterprise', 'business', 'organization', 'org', 'team', 'seat', 'seat', 'admin', 'manager', 'member', 'invite', 'invitation'],
  'api': ['api', 'webhook', 'integration', 'endpoint', 'token', 'key', 'secret', 'rate limit', 'rate limit', 'sdk', 'documentation', 'docs'],
  'security': ['security', 'hack', 'hacked', 'compromise', 'phishing', 'suspicious', 'unauthorized', 'fraud', 'scam', '2fa', 'two factor', 'authenticator'],
  'performance': ['slow', 'lag', 'slow', 'performance', 'speed', 'load', 'loading', 'render', 'ui', 'interface', 'dashboard', 'page'],
  'mobile': ['mobile', 'app', 'android', 'ios', 'iphone', 'android', 'responsive', 'touch', 'swipe'],
  'notification': ['notification', 'alert', 'email', 'sms', 'push', 'notify', 'remind', 'reminder'],
  'export': ['export', 'download', 'csv', 'pdf', 'report', 'generate', 'generate'],
  'urgent': ['urgent', 'critical', 'emergency', 'asap', 'immediately', 'blocked', 'down', 'outage', 'production'],
  'feature_request': ['feature', 'request', 'suggest', 'idea', 'improve', 'enhancement', 'add', 'support', 'would like', 'could you', 'can you'],
  'general_inquiry': ['question', 'question', 'how', 'what', 'where', 'when', 'why', 'help', 'guide', 'tutorial', 'documentation'],
};

// Compile patterns for faster matching
const COMPILED_PATTERNS = {};
const REGEX_SPECIAL_CHARS = /[\\^$.|?*+(){}[\]\\]/g;
Object.entries(TAG_PATTERNS).forEach(([tag, keywords]) => {
  COMPILED_PATTERNS[tag] = keywords.map(k => new RegExp('\\b' + k.replace(REGEX_SPECIAL_CHARS, '\\$&') + '\\b', 'i'));
});

function extractTags(text, options = {}) {
  const { maxTags = 5, minConfidence = 0.1 } = options;
  
  if (!text || typeof text !== 'string') return [];
  
  const lowerText = text.toLowerCase();
  const tokens = tokenizer.tokenize(lowerText);
  const stemmed = tokens.map(t => stemmer.stem(t));
  
  const tagScores = {};
  
  // Check each tag's patterns against the text
  Object.entries(COMPILED_PATTERNS).forEach(([tag, patterns]) => {
    let score = 0;
    let matches = 0;
    
    patterns.forEach(pattern => {
      const regexMatches = lowerText.match(pattern);
      if (regexMatches) {
        matches += regexMatches.length;
        score += regexMatches.length * (1 / (patterns.length || 1));
      }
    });
    
    // Also check stemmed tokens
    stemmed.forEach(token => {
      if (keywords.includes(token)) {
        score += 0.5;
        matches++;
      }
    });
    
    if (matches > 0) {
      tagScores[tag] = score;
    }
  });
  
  // Sort by score and return top tags
  return Object.entries(tagScores)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxTags)
    .filter(([, score]) => score >= minConfidence)
    .map(([tag]) => tag);
}

// Helper to get keywords for a tag (for stemmed matching)
function getKeywordsForTag(tag) {
  return TAG_PATTERNS[tag] || [];
}

// Generate tags for a new ticket
function generateTags(ticketData, userContext = {}) {
  const text = [
    ticketData.subject || '',
    ticketData.message || '',
    ticketData.name || '',
    ticketData.email || '',
    ticketData.page || ''
  ].join(' ');
  
  let tags = extractTags(text, { maxTags: 5, minConfidence: 0.1 });
  
  // Add context-based tags
  if (userContext.subscriptionPlan === 'corporate') {
    tags.push('corporate');
  }
  if (userContext.role === 'admin') {
    tags.push('admin');
  }
  
  // Deduplicate
  return [...new Set(tags)];
}

module.exports = {
  TAG_PATTERNS,
  COMPILED_PATTERNS,
  extractTags,
  generateTags,
  getKeywordsForTag,
};