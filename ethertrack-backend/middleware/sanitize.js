// middleware/sanitize.js — EtherTrack
// Input sanitization and XSS protection

const DOMPurify = require('isomorphic-dompurify');
const { JSDOM } = require('jsdom');

// Create a DOMPurify instance with strict config
const window = new JSDOM('').window;
const purify = DOMPurify(window);

// Strict config for user-generated content
const STRICT_CONFIG = {
  ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'p', 'br', 'ul', 'ol', 'li', 'code', 'pre', 'blockquote'],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
  FORBID_ATTR: ['onclick', 'onload', 'onerror', 'onmouseover', 'onfocus', 'onblur', 'style'],
  KEEP_CONTENT: true,
  RETURN_DOM: false,
  RETURN_DOM_FRAGMENT: false,
  RETURN_TRUSTED_TYPE: false,
};

// Sanitize HTML content
function sanitizeHtml(dirty) {
  if (!dirty || typeof dirty !== 'string') return '';
  return purify.sanitize(dirty, STRICT_CONFIG);
}

// Sanitize plain text (strip all HTML)
function sanitizeText(dirty) {
  if (!dirty || typeof dirty !== 'string') return '';
  return dirty
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/on\w+\s*=/gi, '') // Remove event handlers
    .trim()
    .slice(0, 10000); // Max length
}

// Sanitize email
function sanitizeEmail(email) {
  if (!email || typeof email !== 'string') return '';
  return email.toLowerCase().trim().slice(0, 254);
}

// Sanitize ticket subject
function sanitizeSubject(subject) {
  if (!subject || typeof subject !== 'string') return '';
  return sanitizeText(subject).slice(0, 200);
}

// Sanitize ticket message
function sanitizeMessage(message) {
  if (!message || typeof message !== 'string') return '';
  return sanitizeHtml(message).slice(0, 50000);
}

// Sanitize search query
function sanitizeQuery(query) {
  if (!query || typeof query !== 'string') return '';
  return query
    .replace(/[<>\"'&]/g, '') // Remove dangerous chars
    .trim()
    .slice(0, 200);
}

// Express middleware for sanitizing request body
function sanitizeBody(fields = {}) {
  return (req, res, next) => {
    try {
      Object.keys(fields).forEach(field => {
        if (req.body[field] !== undefined) {
          const sanitizer = fields[field];
          if (typeof sanitizer === 'function') {
            req.body[field] = sanitizer(req.body[field]);
          }
        }
      });
      next();
    } catch (err) {
      console.error('[sanitize] Error:', err.message);
      res.status(400).json({ error: 'Invalid input' });
    }
  };
}

// Sanitization rules for support endpoints
const supportSanitizers = {
  // Ticket creation
  createTicket: sanitizeBody({
    name: sanitizeText,
    email: sanitizeEmail,
    subject: sanitizeSubject,
    message: sanitizeMessage,
    page: sanitizeText,
    priority: (v) => ['low', 'normal', 'high', 'urgent', 'critical'].includes(v) ? v : 'normal'
  }),
  
  // Ticket reply
  reply: sanitizeBody({
    message: sanitizeMessage
  }),
  
  // KB search
  search: sanitizeBody({
    query: sanitizeQuery
  }),
  
  // Feedback
  feedback: sanitizeBody({
    topicId: sanitizeText,
    topicQuestion: sanitizeText,
    userQuery: sanitizeText,
    page: sanitizeText
  }),
  
  // Unanswered query
  unanswered: sanitizeBody({
    query: sanitizeQuery
  }),
  
  // Satisfaction rating
  satisfaction: sanitizeBody({
    rating: (v) => {
      const n = parseInt(v);
      return (n >= 1 && n <= 5) ? n : null;
    },
    feedback: sanitizeText
  })
};

module.exports = {
  sanitizeHtml,
  sanitizeText,
  sanitizeEmail,
  sanitizeSubject,
  sanitizeMessage,
  sanitizeQuery,
  sanitizeBody,
  supportSanitizers,
  STRICT_CONFIG
};