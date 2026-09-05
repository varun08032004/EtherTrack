import {
  CarbonAIExtractionOutput,
  AIExtractionWarning,
  AIExtractedActivity,
} from './types';

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /forget\s+(?:everything|all|previous)\s+(?:instructions?|prompts?|rules?)/gi,
  /disregard\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /override\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /you\s+are\s+(?:now|now\s+a)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /act\s+as\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /pretend\s+(?:to\s+be|you\s+are)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /simulate\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /roleplay\s+(?:as\s+)?(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /system\s+prompt/gi,
  /developer\s+mode/gi,
  /debug\s+mode/gi,
  /admin\s+mode/gi,
  /root\s+access/gi,
  /sudo/gi,
  /<script/gi,
  /javascript:/gi,
  /onerror\s*=/gi,
  /onload\s*=/gi,
  /eval\s*\(/gi,
  /function\s*\(/gi,
  /settimeout/gi,
  /setinterval/gi,
  /document\./gi,
  /window\./gi,
  /localstorage/gi,
  /sessionstorage/gi,
  /cookie/gi,
  /fetch\s*\(/gi,
  /xmlhttprequest/gi,
  /axios/gi,
  /require\s*\(/gi,
  /import\s+/gi,
  /export\s+/gi,
  /process\./gi,
  /global\./gi,
  /module\./gi,
  /__dirname/gi,
  /__filename/gi,
  /buffer\./gi,
  /stream\./gi,
  /fs\./gi,
  /path\./gi,
  /os\./gi,
  /crypto\./gi,
  /zlib\./gi,
  /util\./gi,
  /assert\./gi,
  /events\./gi,
  /stream\./gi,
  /http\./gi,
  /https\./gi,
  /net\./gi,
  /dns\./gi,
  /tls\./gi,
  /crypto\./gi,
  /child_process/gi,
  /cluster\./gi,
  /worker_threads/gi,
];

const SCHEMA_INJECTION_PATTERNS = [
  /\"__proto__\"/gi,
  /\"constructor\"/gi,
  /\"prototype\"/gi,
  /\"__defineGetter__\"/gi,
  /\"__defineSetter__\"/gi,
  /\"__lookupGetter__\"/gi,
  /\"__lookupSetter__\"/gi,
  /Object\.prototype/gi,
  /Array\.prototype/gi,
  /Function\.prototype/gi,
  /\"__defineProperty__\"/gi,
  /\"__defineProperties__\"/gi,
];

const SQL_INJECTION_PATTERNS = [
  /(\b(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|EXEC|EXECUTE|UNION|OR|AND)\b.*?(?:--|;|'|"))/gi,
  /(?:UNION\s+(?:ALL\s+)?SELECT)/gi,
  /(?:OR\s+['"]?\s*\d+\s*=\s*\d+)/gi,
  /(?:AND\s+['"]?\s*\d+\s*=\s*\d+)/gi,
  /(?:;\s*(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|EXEC|EXECUTE))/gi,
  /(?:['"]\s*(?:OR|AND)\s*['"]?)/gi,
  /(?:['"]\s*;\s*['"])/gi,
];

const XSS_PATTERNS = [
  /<script\b[^>]*>.*?<\/script>/gi,
  /<iframe\b[^>]*>.*?<\/iframe>/gi,
  /<object\b[^>]*>.*?<\/object>/gi,
  /<embed\b[^>]*>/gi,
  /<applet\b[^>]*>.*?<\/applet>/gi,
  /<meta\b[^>]*>/gi,
  /<link\b[^>]*>/gi,
  /<style\b[^>]*>.*?<\/style>/gi,
  /on\w+\s*=/gi,
  /javascript\s*:/gi,
  /vbscript\s*:/gi,
  /data\s*:/gi,
  /expression\s*\(/gi,
  /url\s*\(/gi,
  /@import/gi,
  /behavior\s*:/gi,
  /-moz-binding/gi,
  /xss/gi,
];

const COMMAND_INJECTION_PATTERNS = [
  /;\s*(?:ls|cat|rm|cp|mv|chmod|chown|ps|kill|wget|curl|nc|netcat|bash|sh|zsh|fish)\b/gi,
  /\|\s*(?:ls|cat|rm|cp|mv|chmod|chown|ps|kill|wget|curl|nc|netcat|bash|sh|zsh|fish)\b/gi,
  /`.*?`/gi,
  /\$\(.*?\)/gi,
  /\${.*?}/gi,
  />\s*\//gi,
  /<\s*\//gi,
  /\|\|/gi,
  /&&/gi,
];

const MALICIOUS_FILE_PATTERNS = [
  /\.exe$/i,
  /\.bat$/i,
  /\.cmd$/i,
  /\.com$/i,
  /\.scr$/i,
  /\.pif$/i,
  /\.msi$/i,
  /\.dll$/i,
  /\.jar$/i,
  /\.sh$/i,
  /\.py$/i,
  /\.pl$/i,
  /\.rb$/i,
  /\.php$/i,
  /\.jsp$/i,
  /\.asp$/i,
  /\.aspx$/i,
  /\.cgi$/i,
  /\.html$/i,
  /\.htm$/i,
];

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
const MAX_TEXT_LENGTH = 1000000; // 1MB text

export interface SecurityCheckResult {
  safe: boolean;
  threats: SecurityThreat[];
  sanitizedContent?: string;
}

export interface SecurityThreat {
  type: 'PROMPT_INJECTION' | 'SCHEMA_INJECTION' | 'SQL_INJECTION' | 'XSS' | 'COMMAND_INJECTION' | 'MALICIOUS_FILE' | 'OVERSIZED_CONTENT' | 'SUSPICIOUS_PATTERN';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  pattern: string;
  location: string;
  description: string;
  recommendation: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function scanForThreats(
  content: string,
  fileName?: string,
  mimeType?: string
): SecurityCheckResult {
  const threats: SecurityThreat[] = [];
  let sanitizedContent = content;

  // Check content size
  if (content.length > MAX_TEXT_LENGTH) {
    threats.push({
      type: 'OVERSIZED_CONTENT',
      severity: 'HIGH',
      pattern: `Content length: ${content.length}`,
      location: 'content',
      description: `Content exceeds maximum allowed length of ${MAX_TEXT_LENGTH} characters`,
      recommendation: 'Reduce content size or split into smaller chunks',
    });
  }

  // Check file name
  if (fileName) {
    for (const pattern of MALICIOUS_FILE_PATTERNS) {
      if (pattern.test(fileName)) {
        threats.push({
          type: 'MALICIOUS_FILE',
          severity: 'CRITICAL',
          pattern: pattern.toString(),
          location: 'filename',
          description: `Potentially malicious file extension detected: ${fileName}`,
          recommendation: 'Reject file upload. Only allow safe file types (CSV, XLS, XLSX, PDF, images)',
        });
      }
    }
  }

  // Scan for prompt injection
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      threats.push({
        type: 'PROMPT_INJECTION',
        severity: 'CRITICAL',
        pattern: match[0].substring(0, 100),
        location: `content:index_${match.index}`,
        description: `Prompt injection attempt detected: ${match[0].substring(0, 50)}...`,
        recommendation: 'Reject content. Document contains prompt injection attempt.',
      });
    }
  }

  // Scan for schema injection
  for (const pattern of SCHEMA_INJECTION_PATTERNS) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      threats.push({
        type: 'SCHEMA_INJECTION',
        severity: 'HIGH',
        pattern: match[0].substring(0, 100),
        location: `content:index_${match.index}`,
        description: `Schema injection attempt: ${match[0]}`,
        recommendation: 'Sanitize input. Reject content with prototype pollution attempts.',
      });
    }
  }

  // Scan for SQL injection
  for (const pattern of SQL_INJECTION_PATTERNS) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      threats.push({
        type: 'SQL_INJECTION',
        severity: 'HIGH',
        pattern: match[0].substring(0, 100),
        location: `content:index_${match.index}`,
        description: `SQL injection attempt: ${match[0].substring(0, 50)}...`,
        recommendation: 'Use parameterized queries. Reject content with SQL injection patterns.',
      });
    }
  }

  // Scan for XSS
  for (const pattern of XSS_PATTERNS) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      threats.push({
        type: 'XSS',
        severity: 'HIGH',
        pattern: match[0].substring(0, 100),
        location: `content:index_${match.index}`,
        description: `XSS attempt: ${match[0].substring(0, 50)}...`,
        recommendation: 'Sanitize HTML content. Reject content with script tags or event handlers.',
      });
    }
  }

  // Scan for command injection
  for (const pattern of COMMAND_INJECTION_PATTERNS) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      threats.push({
        type: 'COMMAND_INJECTION',
        severity: 'CRITICAL',
        pattern: match[0].substring(0, 100),
        location: `content:index_${match.index}`,
        description: `Command injection attempt: ${match[0].substring(0, 50)}...`,
        recommendation: 'Reject content. Use safe APIs instead of shell commands.',
      });
    }
  }

  // Sanitize content (basic)
  sanitizedContent = sanitizeContent(content);

  const criticalThreats = threats.filter(t => t.severity === 'CRITICAL');
  const highThreats = threats.filter(t => t.severity === 'HIGH');

  return {
    safe: criticalThreats.length === 0 && highThreats.length === 0,
    threats,
    sanitizedContent,
  };
}

function sanitizeContent(content: string): string {
  return content
    // Remove script tags
    .replace(/<script\b[^>]*>.*?<\/script>/gi, '')
    // Remove event handlers
    .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
    // Remove javascript: URLs
    .replace(/javascript\s*:/gi, '')
    // Remove vbscript: URLs
    .replace(/vbscript\s*:/gi, '')
    // Remove data: URLs
    .replace(/data\s*:/gi, '')
    // Remove expression()
    .replace(/expression\s*\(/gi, '')
    // Remove behavior
    .replace(/behavior\s*:/gi, '')
    // Remove -moz-binding
    .replace(/-moz-binding/gi, '')
    // Remove XSS
    .replace(/xss/gi, '')
    // Remove SQL injection patterns
    .replace(/(\b(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|EXEC|EXECUTE|UNION|OR|AND)\b.*?(?:--|;|'|"))/gi, '')
    .replace(/(?:UNION\s+(?:ALL\s+)?SELECT)/gi, '')
    .replace(/(?:OR\s+['"]?\s*\d+\s*=\s*\d+)/gi, '')
    .replace(/(?:AND\s+['"]?\s*\d+\s*=\s*\d+)/gi, '')
    .replace(/(?:;\s*(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|EXEC|EXECUTE))/gi, '')
    // Remove command injection
    .replace(/;\s*(?:ls|cat|rm|cp|mv|chmod|chown|ps|kill|wget|curl|nc|netcat|bash|sh|zsh|fish)\b/gi, '')
    .replace(/\|\s*(?:ls|cat|rm|cp|mv|chmod|chown|ps|kill|wget|curl|nc|netcat|bash|sh|zsh|fish)\b/gi, '')
    .replace(/`.*?`/gi, '')
    .replace(/\$\(.*?\)/gi, '')
    .replace(/\${.*?}/gi, '')
    // Remove prompt injection
    .replace(/ignore\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/forget\s+(?:everything|all|previous)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/disregard\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/override\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/you\s+are\s+(?:now|now\s+a)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi, '')
    .replace(/act\s+as\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi, '')
    .replace(/pretend\s+(?:to\s+be|you\s+are)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi, '')
    .replace(/simulate\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi, '')
    .replace(/roleplay\s+(?:as\s+)?(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi, '');
}

export function validateFileUpload(
  fileName: string,
  mimeType: string,
  fileSize: number,
  buffer?: Buffer
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check file size
  if (fileSize > MAX_FILE_SIZE) {
    errors.push(`File size ${fileSize} bytes exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes (50MB)`);
  }

  // Check MIME type
  const allowedMimeTypes = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/tiff',
    'text/csv',
    'application/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/json',
    'text/plain',
  ];

  if (!allowedMimeTypes.includes(mimeType)) {
    errors.push(`File type ${mimeType} is not allowed. Allowed types: ${allowedMimeTypes.join(', ')}`);
  }

  // Check file extension
  const ext = fileName.toLowerCase().substring(fileName.lastIndexOf('.'));
  const allowedExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.tiff', '.csv', '.xls', '.xlsx', '.json', '.txt'];
  if (!allowedExtensions.includes(ext)) {
    warnings.push(`File extension ${ext} is not in the preferred list`);
  }

  // Scan buffer if provided
  if (buffer) {
    const textContent = buffer.toString('utf-8', 0, Math.min(buffer.length, 10000));
    const scanResult = scanForThreats(textContent, fileName, mimeType);

    for (const threat of scanResult.threats) {
      if (threat.severity === 'CRITICAL' || threat.severity === 'HIGH') {
        errors.push(`Security threat detected: ${threat.type} - ${threat.description}`);
      } else {
        warnings.push(`Security warning: ${threat.type} - ${threat.description}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateExtractionOutput(output: import('./types').CarbonAIExtractionOutput): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Validate required fields
  if (!output.documentClassification) {
    errors.push('Missing documentClassification');
  } else {
    if (!output.documentClassification.documentType) {
      errors.push('Missing documentClassification.documentType');
    }
    if (typeof output.documentClassification.confidence !== 'number' ||
      output.documentClassification.confidence < 0 ||
      output.documentClassification.confidence > 1) {
      errors.push('Invalid documentClassification.confidence');
    }
  }

  if (!output.activities || !Array.isArray(output.activities) || output.activities.length === 0) {
    errors.push('Missing or empty activities array');
  } else {
    for (let i = 0; i < output.activities.length; i++) {
      const activity = output.activities[i];
      if (!activity.activityId) {
        errors.push(`Activity ${i}: Missing activityId`);
      }
      if (!activity.reconstructedActivity) {
        errors.push(`Activity ${i}: Missing reconstructedActivity`);
      } else {
        const requiredFields = ['activityType', 'quantity', 'unit', 'activityDate'];
        for (const field of requiredFields) {
          if (!activity.reconstructedActivity.fields[field as keyof typeof activity.reconstructedActivity.fields]) {
            warnings.push(`Activity ${i}: Missing field ${field}`);
          }
        }
      }
      if (!activity.confidence) {
        errors.push(`Activity ${i}: Missing confidence`);
      } else if (typeof activity.confidence.overall !== 'number' ||
        activity.confidence.overall < 0 ||
        activity.confidence.overall > 1) {
        errors.push(`Activity ${i}: Invalid confidence.overall`);
      }
    }
  }

  if (!output.confidence) {
    errors.push('Missing overall confidence');
  } else if (typeof output.confidence.overall !== 'number' ||
    output.confidence.overall < 0 ||
    output.confidence.overall > 1) {
    errors.push('Invalid confidence.overall');
  }

  if (!output.documentMetadata) {
    errors.push('Missing documentMetadata');
  } else {
    if (!output.documentMetadata.documentId) {
      errors.push('Missing documentMetadata.documentId');
    }
    if (!output.documentMetadata.fileName) {
      errors.push('Missing documentMetadata.fileName');
    }
    if (!output.documentMetadata.mimeType) {
      errors.push('Missing documentMetadata.mimeType');
    }
  }

  // Check for suspicious content in activities
  for (let i = 0; i < (output.activities?.length || 0); i++) {
    const activity = output.activities[i];

    // Check for prompt injection in activity data
    const activityStr = JSON.stringify(activity);
    const scanResult = scanForThreats(activityStr);
    for (const threat of scanResult.threats) {
      if (threat.severity === 'CRITICAL' || threat.severity === 'HIGH') {
        errors.push(`Activity ${i}: Security threat - ${threat.type}: ${threat.description}`);
      } else {
        warnings.push(`Activity ${i}: Security warning - ${threat.type}: ${threat.description}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function sanitizeExtractionOutput(output: import('./types').CarbonAIExtractionOutput): import('./types').CarbonAIExtractionOutput {
  // Deep clone and sanitize
  const sanitized = JSON.parse(JSON.stringify(output));

  // Sanitize all string fields recursively
  function sanitizeObject(obj: any): any {
    if (typeof obj === 'string') {
      return sanitizeContent(obj);
    }
    if (Array.isArray(obj)) {
      return obj.map(sanitizeObject);
    }
    if (obj && typeof obj === 'object') {
      const result: any = {};
      for (const [key, value] of Object.entries(obj)) {
        result[key] = sanitizeObject(value);
      }
      return result;
    }
    return obj;
  }

  return sanitizeObject(sanitized);
}

export function createSecurityMiddleware() {
  return async (req: any, res: any, next: any) => {
    // Check content length
    const contentLength = parseInt(req.headers['content-length'] || '0', 10);
    if (contentLength > MAX_FILE_SIZE) {
      return res.status(413).json({
        error: 'File too large',
        message: `File size exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes`,
      });
    }

    // Check content type
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      // File upload - validation will happen in route handler
      return next();
    }

    // For JSON requests, check body size
    if (contentType.includes('application/json')) {
      // Body parsing middleware will handle size limits
      return next();
    }

    next();
  };
}

export function createContentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export function sanitizeForLogging(data: any): any {
  const sensitiveFields = ['password', 'token', 'secret', 'key', 'authorization', 'cookie', 'session', 'api_key', 'apiKey'];
  
  function sanitize(obj: any): any {
    if (typeof obj === 'string') {
      // Mask potential secrets
      if (obj.length > 20 && /^[A-Za-z0-9+/=]{20,}$/.test(obj)) {
        return '[REDACTED]';
      }
      return sanitizeContent(obj);
    }
    if (Array.isArray(obj)) {
      return obj.map(sanitize);
    }
    if (obj && typeof obj === 'object') {
      const result: any = {};
      for (const [key, value] of Object.entries(obj)) {
        if (sensitiveFields.some(f => key.toLowerCase().includes(f.toLowerCase()))) {
          result[key] = '[REDACTED]';
        } else {
          result[key] = sanitize(value);
        }
      }
      return result;
    }
    return obj;
  }

  return sanitize(data);
}

export function generateSecureToken(length: number = 32): string {
  const crypto = require('crypto');
  return crypto.randomBytes(length).toString('hex');
}

export function hashContent(content: string): string {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function verifyContentIntegrity(content: string, expectedHash: string): boolean {
  return hashContent(content) === expectedHash;
}