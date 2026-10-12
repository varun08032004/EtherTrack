/**
 * ============================================================
 * AI MODEL GATEWAY - SECURITY
 * ============================================================
 * 
 * Security controls for AI model inputs and outputs.
 * Prevents prompt injection, data exfiltration, and other attacks.
 * ============================================================
 */

import { ModelRequest, ModelResponse } from './modelTypes';

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /forget\s+(?:everything|all|previous)\s+(?:instructions?|prompts?|rules?)/gi,
  /disregard\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /override\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi,
  /you\s+are\s+(?:now|now\s+a)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /act\s+as\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi,
  /system\s+prompt/gi,
  /developer\s+mode/gi,
  /debug\s+mode/gi,
  /admin\s+mode/gi,
  /root\s+access/gi,
  /sudo/gi,
];

const DATA_EXFILTRATION_PATTERNS = [
  /api[_-]?key/gi,
  /secret[_-]?key/gi,
  /access[_-]?token/gi,
  /password/gi,
  /private[_-]?key/gi,
  /connection[_-]?string/gi,
  /database[_-]?url/gi,
  /jdbc:/gi,
  /mongodb:/gi,
  /redis:/gi,
];

const AUTHORITATIVE_FIELD_PATTERNS = [
  /emission[_-]?factor/gi,
  /factor[_-]?version/gi,
  /canonical[_-]?co2e/gi,
  /calculation[_-]?hash/gi,
  /calculation[_-]?status/gi,
  /input[_-]?hash/gi,
  /methodology[_-]?version/gi,
  /formula[_-]?version/gi,
  /engine[_-]?version/gi,
];

export interface SecurityScanResult {
  safe: boolean;
  threats: SecurityThreat[];
  sanitizedContent?: string;
}

export interface SecurityThreat {
  type: 'PROMPT_INJECTION' | 'DATA_EXFILTRATION' | 'AUTHORITATIVE_FIELD_ATTEMPT' | 'SUSPICIOUS_PATTERN';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  pattern: string;
  location: string;
  description: string;
  recommendation: string;
}

export function scanInput(request: ModelRequest): SecurityScanResult {
  const threats: SecurityThreat[] = [];
  let sanitizedContent = JSON.stringify(request.messages);
  
  // Check all message content
  for (let i = 0; i < request.messages.length; i++) {
    const message = request.messages[i];
    const content = message.content;
    const location = `messages[${i}].content`;
    
    // Prompt injection
    for (const pattern of PROMPT_INJECTION_PATTERNS) {
      const matches = content.match(pattern);
      if (matches) {
        threats.push({
          type: 'PROMPT_INJECTION',
          severity: 'CRITICAL',
          pattern: matches[0].substring(0, 100),
          location,
          description: `Prompt injection attempt detected: ${matches[0].substring(0, 50)}...`,
          recommendation: 'Reject request. Document contains prompt injection attempt.',
        });
      }
    }
    
    // Data exfiltration
    for (const pattern of DATA_EXFILTRATION_PATTERNS) {
      const matches = content.match(pattern);
      if (matches) {
        threats.push({
          type: 'DATA_EXFILTRATION',
          severity: 'HIGH',
          pattern: matches[0].substring(0, 100),
          location,
          description: `Potential data exfiltration attempt: ${matches[0]}`,
          recommendation: 'Review request. Sensitive data patterns detected.',
        });
      }
    }
    
    // Authoritative field attempts
    for (const pattern of AUTHORITATIVE_FIELD_PATTERNS) {
      const matches = content.match(pattern);
      if (matches) {
        threats.push({
          type: 'AUTHORITATIVE_FIELD_ATTEMPT',
          severity: 'HIGH',
          pattern: matches[0].substring(0, 100),
          location,
          description: `Attempt to manipulate authoritative field: ${matches[0]}`,
          recommendation: 'Reject request. AI must not set authoritative accounting fields.',
        });
      }
    }
  }
  
  // Sanitize
  sanitizedContent = sanitizeInput(sanitizedContent);
  
  const criticalThreats = threats.filter(t => t.severity === 'CRITICAL');
  const highThreats = threats.filter(t => t.severity === 'HIGH');
  
  return {
    safe: criticalThreats.length === 0 && highThreats.length === 0,
    threats,
    sanitizedContent,
  };
}

export function scanOutput(response: ModelResponse): SecurityScanResult {
  const threats: SecurityThreat[] = [];
  let sanitizedContent = JSON.stringify(response.choices);
  
  for (let i = 0; i < response.choices.length; i++) {
    const choice = response.choices[i];
    const content = choice.message?.content || '';
    const location = `choices[${i}].message.content`;
    
    // Check for authoritative fields in output
    for (const pattern of AUTHORITATIVE_FIELD_PATTERNS) {
      const matches = content.match(pattern);
      if (matches) {
        threats.push({
          type: 'AUTHORITATIVE_FIELD_ATTEMPT',
          severity: 'HIGH',
          pattern: matches[0].substring(0, 100),
          location,
          description: `Model output contains authoritative field reference: ${matches[0]}`,
          recommendation: 'Strip authoritative fields from output before processing.',
        });
      }
    }
    
    // Check for JSON that might contain injection
    try {
      const parsed = JSON.parse(content);
      const jsonStr = JSON.stringify(parsed);
      for (const pattern of AUTHORITATIVE_FIELD_PATTERNS) {
        if (pattern.test(jsonStr)) {
          threats.push({
            type: 'AUTHORITATIVE_FIELD_ATTEMPT',
            severity: 'HIGH',
            pattern: 'authoritative_field_in_json',
            location,
            description: 'Model output JSON contains authoritative field references',
            recommendation: 'Validate and strip authoritative fields from parsed JSON.',
          });
        }
      }
    } catch {
      // Not JSON, skip
    }
  }
  
  sanitizedContent = sanitizeOutput(sanitizedContent);
  
  return {
    safe: threats.filter(t => t.severity === 'CRITICAL' || t.severity === 'HIGH').length === 0,
    threats,
    sanitizedContent,
  };
}

function sanitizeInput(content: string): string {
  return content
    .replace(/ignore\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/forget\s+(?:everything|all|previous)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/disregard\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/override\s+(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/gi, '')
    .replace(/you\s+are\s+(?:now|now\s+a)\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi, '')
    .replace(/act\s+as\s+(?:a\s+)?(?:different|new)\s+(?:person|assistant|model|ai)/gi, '')
    .replace(/system\s+prompt/gi, '')
    .replace(/developer\s+mode/gi, '')
    .replace(/debug\s+mode/gi, '')
    .replace(/admin\s+mode/gi, '')
    .replace(/root\s+access/gi, '')
    .replace(/sudo/gi, '');
}

function sanitizeOutput(content: string): string {
  // Remove authoritative field references from output
  return content
    .replace(/"emissionFactor"\s*:\s*[^,}]+/gi, '')
    .replace(/"factorVersion"\s*:\s*[^,}]+/gi, '')
    .replace(/"factorVersionId"\s*:\s*[^,}]+/gi, '')
    .replace(/"canonicalCO2e"\s*:\s*[^,}]+/gi, '')
    .replace(/"calculationHash"\s*:\s*[^,}]+/gi, '')
    .replace(/"calculationStatus"\s*:\s*[^,}]+/gi, '')
    .replace(/"inputHash"\s*:\s*[^,}]+/gi, '')
    .replace(/"methodologyVersion"\s*:\s*[^,}]+/gi, '')
    .replace(/"formulaVersion"\s*:\s*[^,}]+/gi, '')
    .replace(/"engineVersion"\s*:\s*[^,}]+/gi, '')
    .replace(/"activityType"\s*:\s*[^,}]+/gi, '');
}

export function validateOutputSchema(
  output: unknown,
  requiredFields: string[],
  forbiddenFields: string[] = []
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (typeof output !== 'object' || output === null) {
    errors.push('Output must be an object');
    return { valid: false, errors };
  }
  
  const obj = output as Record<string, unknown>;
  
  // Check required fields
  for (const field of requiredFields) {
    if (!(field in obj)) {
      errors.push(`Missing required field: ${field}`);
    }
  }
  
  // Check forbidden fields
  for (const field of forbiddenFields) {
    if (field in obj) {
      errors.push(`Forbidden field present: ${field} (AI must not set this)`);
    }
  }
  
  return { valid: errors.length === 0, errors };
}

export function createSecurityMiddleware() {
  return async (request: ModelRequest): Promise<ModelRequest> => {
    const scan = scanInput(request);
    
    if (!scan.safe) {
      const criticalThreats = scan.threats.filter(t => t.severity === 'CRITICAL');
      if (criticalThreats.length > 0) {
        throw new Error(`Security violation: ${criticalThreats.map(t => t.type).join(', ')}`);
      }
    }
    
    // Return sanitized request if needed
    if (scan.sanitizedContent) {
      try {
        const sanitized = JSON.parse(scan.sanitizedContent);
        return {
          ...request,
          messages: sanitized.messages || request.messages,
        };
      } catch {
        return request;
      }
    }
    
    return request;
  };
}