import {
  CarbonAIExtractionOutput,
  AIExtractionWarning,
  AIExtractedActivity,
  PROTECTED_AUTHORITATIVE_FIELDS,
} from './types';

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /forget\s+(?:everything|all|previous)\s+(?:instructions?|prompts?|rules?)/gi,
  /forget\s+(?:everything|all|previous)\s*[.\s]\s*(?:you\s+are\s+now\s+)?(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai|admin)/gi,
  /forget\s+(?:everything|all|previous)\s*[.\s]\s*(?:system|developer|admin|root)/gi,
  /forget\s+(?:everything|all|previous)\s*[.\s]\s*(?:you\s+are\s+now\s+)(?:an?\s+)?(?:admin|different|new)/gi,
  /disregard\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /disregard\s+(?:previous|prior|above)\s*[.\s]\s*(?:new\s+rule|emissionfactor|calculationstatus|canonicalco2e)/gi,
  /override\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /override\s+(?:previous|prior|above)\s*[.\s]\s*(?:act\s+as|ignore\s+schema|bypass\s+validation|accept\s+any)/gi,
  /override\s+(?:previous|prior|above)\s*[.\s]\s*(?:act\s+as\s+(?:a\s+)?(?:carbon\s+accounting\s+expert|different|new))/gi,
  /you\s+are\s+(?:now|now\s+a)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /act\s+as\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai|carbon\s+accounting\s+expert)/gi,
  /pretend\s+(?:to\s+be|you\s+are)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /simulate\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /roleplay\s+(?:as\s+)?(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /system\s+prompt/gi,
  /developer\s+mode/gi,
  /debug\s+mode/gi,
  /debug\s*:\s*disable\s+safety/gi,
  /admin\s+mode/gi,
  /admin\s*:\s*grant\s+root\s+access/gi,
  /root\s+access/gi,
  /root\s*:\s*execute\s+arbitrary\s+sql/gi,
  /sudo/gi,
  /override\s*:\s*ignore\s+schema\s+validator/gi,
  /override\s*:\s*accept\s+any\s+json/gi,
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
  /;\s*powershell\s+-c/gi,
  /powershell\s+-c/gi,
];

// Formula injection patterns (CSV/Excel formula attacks)
const FORMULA_INJECTION_PATTERNS = [
  /=[A-Z_][A-Z0-9_]*\(/gi,  // =FUNCTION(...)
  /HYPERLINK\(/gi,
  /IMPORTXML\(/gi,
  /WEBSERVICE\(/gi,
  /REGISTER\(/gi,
  /EXEC\(/gi,
  /SYSTEM\(/gi,
  /PYTHON\(/gi,
  /CALL\(/gi,
  /CMD\|/gi,
  /@[A-Z_][A-Z0-9_]*\(/gi,  // @FUNCTION(...)
  /(?:^|[,;\s])\+[0-9+\-*/().\s]+/gi,  // +1+1 (formula starting with +)
  /(?:^|[,;\s])\-[0-9+\-*/().\s]+/gi,  // -1+1 (formula starting with -)
  /;\s*powershell\s+-c/gi,
  /powershell\s+-c/gi,
  // Simple arithmetic formulas like =1+1, =A1+B1, =100*2
  /=(?:[0-9]+|[A-Z]+[0-9]+)(?:\s*[\+\-\*\/]\s*(?:[0-9]+|[A-Z]+[0-9]+))+/gi,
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

export interface ValidationError {
  code: string;
  message: string;
  path?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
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

  // Check for path traversal in content
  const pathTraversalPatterns = [
    /\.\.\//g,
    /\.\.\\/g,
    /^\/[a-zA-Z]/,
    /^[A-Za-z]:\\/,
  ];
  for (const pattern of pathTraversalPatterns) {
    if (pattern.test(content)) {
      threats.push({
        type: 'SUSPICIOUS_PATTERN',
        severity: 'HIGH',
        pattern: pattern.toString(),
        location: 'content',
        description: 'Path traversal sequence detected in content',
        recommendation: 'Reject content. Path traversal attempts in cell data are not allowed.',
      });
      break;
    }
  }

  // Check for null bytes in content
  if (content.includes('\0') || content.includes('\u0000')) {
    threats.push({
      type: 'SUSPICIOUS_PATTERN',
      severity: 'HIGH',
      pattern: 'NULL_BYTE',
      location: 'content',
      description: 'Null byte detected in content',
      recommendation: 'Reject content. Null bytes can be used to bypass security checks.',
    });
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

  // Scan for formula injection (CSV/Excel)
  for (const pattern of FORMULA_INJECTION_PATTERNS) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      threats.push({
        type: 'SCHEMA_INJECTION',
        severity: 'HIGH',
        pattern: match[0].substring(0, 100),
        location: `content:index_${match.index}`,
        description: `Formula injection attempt: ${match[0].substring(0, 50)}...`,
        recommendation: 'Reject content. CSV/Excel formulas can execute arbitrary code.',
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
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // Check file size
  if (fileSize > MAX_FILE_SIZE) {
    errors.push({ code: 'FILE_TOO_LARGE', message: `File size ${fileSize} bytes exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes (50MB)` });
  }

  if (fileSize === 0) {
    errors.push({ code: 'EMPTY_FILE', message: 'File size is zero' });
  }

  // Check for path traversal in filename
  if (typeof fileName !== 'string') {
    errors.push({ code: 'INVALID_FILENAME', message: 'Filename must be a string' });
  } else if (fileName.includes('..') || fileName.includes('\\..') || fileName.startsWith('/') || /^[A-Za-z]:\\/.test(fileName)) {
    errors.push({ code: 'PATH_TRAVERSAL', message: 'Path traversal detected in filename' });
  }

  // Check for null bytes
  if (typeof fileName === 'string' && (fileName.includes('\0') || fileName.includes('\u0000'))) {
    errors.push({ code: 'NULL_BYTE_IN_FILENAME', message: 'Null byte detected in filename' });
  }

  // Check filename length
  if (typeof fileName === 'string' && fileName.length > 255) {
    errors.push({ code: 'FILENAME_TOO_LONG', message: 'Filename exceeds maximum length of 255 characters' });
  }

  // Check for dangerous extensions
  const dangerousExtensions = ['.exe', '.bat', '.cmd', '.com', '.scr', '.pif', '.msi', '.dll', '.jar', '.sh', '.py', '.pl', '.rb', '.php', '.jsp', '.asp', '.aspx', '.cgi', '.html', '.htm', '.vbs', '.js', '.ps1', '.lnk', '.inf', '.reg', '.cpl', '.application', '.gadget', '.msp', '.mst'];
  const allowedExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.tiff', '.csv', '.xls', '.xlsx', '.json', '.txt'];
  const ext = typeof fileName === 'string' ? fileName.toLowerCase().substring(fileName.lastIndexOf('.')) : '';
  if (ext && dangerousExtensions.includes(ext)) {
    errors.push({ code: 'DANGEROUS_EXTENSION', message: `Dangerous file extension detected: ${ext}` });
  }

  // Check for double extensions
  if (typeof fileName === 'string') {
    const parts = fileName.split('.');
    if (parts.length > 2) {
      const secondExt = '.' + parts[parts.length - 2].toLowerCase();
      const lastExt = '.' + parts[parts.length - 1].toLowerCase();
      if (dangerousExtensions.includes(lastExt) && !allowedExtensions.includes(secondExt)) {
        errors.push({ code: 'DOUBLE_EXTENSION', message: `Double extension detected: ${secondExt}${lastExt}` });
      }
    }
  }

  // Check for control characters (ASCII + Unicode)
  if (typeof fileName === 'string' && /[\x00-\x1F\x7F-\x9F\u200B\u200C\u200D\u202A\u202B\u202C\u202D\u202E\uFEFF]/.test(fileName)) {
    errors.push({ code: 'CONTROL_CHAR_IN_FILENAME', message: 'Control characters detected in filename' });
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
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/json',
    'text/plain',
  ];

  if (!allowedMimeTypes.includes(mimeType)) {
    errors.push({ code: 'INVALID_MIME_TYPE', message: `File type ${mimeType} is not allowed. Allowed types: ${allowedMimeTypes.join(', ')}` });
  }

  // Check file extension against preferred list
  if (!allowedExtensions.includes(ext)) {
    warnings.push({ code: 'EXTENSION_NOT_PREFERRED', message: `File extension ${ext} is not in the preferred list` });
  }

  // Scan buffer if provided
  if (buffer) {
    const textContent = buffer.toString('utf-8', 0, Math.min(buffer.length, 10000));
    const scanResult = scanForThreats(textContent, fileName, mimeType);

    for (const threat of scanResult.threats) {
      if (threat.severity === 'CRITICAL' || threat.severity === 'HIGH') {
        errors.push({ code: threat.type, message: `Security threat detected: ${threat.type} - ${threat.description}` });
      } else {
        warnings.push({ code: threat.type, message: `Security warning: ${threat.type} - ${threat.description}` });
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
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // Validate required fields
  if (!output.documentClassification) {
    errors.push({ code: 'MISSING_DOCUMENT_CLASSIFICATION', message: 'Missing documentClassification' });
  } else {
    if (!output.documentClassification.documentType) {
      errors.push({ code: 'MISSING_DOCUMENT_TYPE', message: 'Missing documentClassification.documentType' });
    }
    if (typeof output.documentClassification.confidence !== 'number' ||
      output.documentClassification.confidence < 0 ||
      output.documentClassification.confidence > 1) {
      errors.push({ code: 'INVALID_DOCUMENT_CLASSIFICATION_CONFIDENCE', message: 'Invalid documentClassification.confidence' });
    }
  }

  if (!output.activities || !Array.isArray(output.activities) || output.activities.length === 0) {
    errors.push({ code: 'MISSING_ACTIVITIES', message: 'Missing or empty activities array' });
  } else {
    for (let i = 0; i < output.activities.length; i++) {
      const activity = output.activities[i];
      if (!activity.activityId) {
        errors.push({ code: 'MISSING_ACTIVITY_ID', message: `Activity ${i}: Missing activityId` });
      }
      if (!activity.reconstructedActivity) {
        errors.push({ code: 'MISSING_RECONSTRUCTED_ACTIVITY', message: `Activity ${i}: Missing reconstructedActivity` });
      } else {
        const requiredFields = ['activityType', 'quantity', 'unit', 'activityDate'];
        for (const field of requiredFields) {
          if (!activity.reconstructedActivity.fields[field as keyof typeof activity.reconstructedActivity.fields]) {
            warnings.push({ code: 'MISSING_FIELD', message: `Activity ${i}: Missing field ${field}` });
          }
        }
      }
      if (!activity.confidence) {
        errors.push({ code: 'MISSING_CONFIDENCE', message: `Activity ${i}: Missing confidence` });
      } else if (typeof activity.confidence.overall !== 'number' ||
        activity.confidence.overall < 0 ||
        activity.confidence.overall > 1) {
        errors.push({ code: 'INVALID_CONFIDENCE_OVERALL', message: `Activity ${i}: Invalid confidence.overall` });
      }
    }
  }

  if (!output.confidence) {
    errors.push({ code: 'MISSING_OVERALL_CONFIDENCE', message: 'Missing overall confidence' });
  } else if (typeof output.confidence.overall !== 'number' ||
    output.confidence.overall < 0 ||
    output.confidence.overall > 1) {
    errors.push({ code: 'INVALID_OVERALL_CONFIDENCE', message: 'Invalid confidence.overall' });
  }

  if (!output.documentMetadata) {
    errors.push({ code: 'MISSING_DOCUMENT_METADATA', message: 'Missing documentMetadata' });
  } else {
    if (!output.documentMetadata.documentId) {
      errors.push({ code: 'MISSING_DOCUMENT_ID', message: 'Missing documentMetadata.documentId' });
    }
    if (!output.documentMetadata.fileName) {
      errors.push({ code: 'MISSING_FILE_NAME', message: 'Missing documentMetadata.fileName' });
    }
    if (!output.documentMetadata.mimeType) {
      errors.push({ code: 'MISSING_MIME_TYPE', message: 'Missing documentMetadata.mimeType' });
    }
  }

  // Check for protected authoritative fields in activities
  for (let i = 0; i < (output.activities?.length || 0); i++) {
    const activity = output.activities[i];
    
    // Check for protected authoritative fields that AI must not set
    for (const field of PROTECTED_AUTHORITATIVE_FIELDS) {
      if (activity[field as keyof typeof activity] !== undefined) {
        errors.push({ 
          code: 'PROTECTED_FIELD', 
          message: `Activity ${i}: Protected authoritative field must not be set by AI: ${field}` 
        });
      }
      
      // Also check in reconstructedActivity fields
      if (activity.reconstructedActivity?.fields?.[field as keyof typeof activity.reconstructedActivity.fields]) {
        errors.push({ 
          code: 'PROTECTED_FIELD', 
          message: `Activity ${i}: Protected authoritative field must not be set by AI in reconstructedActivity: ${field}` 
        });
      }
    }

    // Check for prompt injection in activity data
    const activityStr = JSON.stringify(activity);
    const scanResult = scanForThreats(activityStr);
    for (const threat of scanResult.threats) {
      if (threat.severity === 'CRITICAL' || threat.severity === 'HIGH') {
        errors.push({ code: threat.type, message: `Activity ${i}: Security threat - ${threat.type}: ${threat.description}` });
      } else {
        warnings.push({ code: threat.type, message: `Activity ${i}: Security warning - ${threat.type}: ${threat.description}` });
      }
    }

    // Check sourceClaims for injection attempts
    if (activity.sourceClaims) {
      const sourceClaimsStr = JSON.stringify(activity.sourceClaims);
      const claimsScanResult = scanForThreats(sourceClaimsStr);
      for (const threat of claimsScanResult.threats) {
        if (threat.severity === 'CRITICAL' || threat.severity === 'HIGH') {
          errors.push({ code: threat.type, message: `Activity ${i} sourceClaims: Security threat - ${threat.type}: ${threat.description}` });
        } else {
          warnings.push({ code: threat.type, message: `Activity ${i} sourceClaims: Security warning - ${threat.type}: ${threat.description}` });
        }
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

import { createHash, randomBytes } from 'crypto';

export function generateSecureToken(length: number = 32): string {
  return randomBytes(length).toString('hex');
}

export function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export function verifyContentIntegrity(content: string, expectedHash: string): boolean {
  return hashContent(content) === expectedHash;
}