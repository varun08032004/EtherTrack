const fs = require('fs');
const content = fs.readFileSync('src/services/ingestion/errors.ts', 'utf8');
const additionalExports = `
// Individual exports for direct access
export const invalidRequest = IngestionErrors.invalidRequest;
export const unsupportedSourceType = IngestionErrors.unsupportedSourceType;
export const invalidPayload = IngestionErrors.invalidPayload;
export const missingOrganization = IngestionErrors.missingOrganization;
export const missingRequiredField = IngestionErrors.missingRequiredField;
export const invalidFieldValue = IngestionErrors.invalidFieldValue;
export const ambiguousFieldMapping = IngestionErrors.ambiguousFieldMapping;
export const ambiguousDateFormat = IngestionErrors.ambiguousDateFormat;
export const invalidDate = IngestionErrors.invalidDate;
export const invalidUnit = IngestionErrors.invalidUnit;
export const unknownActivity = IngestionErrors.unknownActivity;
export const ambiguousActivity = IngestionErrors.ambiguousActivity;
export const invalidQuantity = IngestionErrors.invalidQuantity;
export const duplicateRecord = IngestionErrors.duplicateRecord;
export const lowConfidenceData = IngestionErrors.lowConfidenceData;
export const requiresUserReview = IngestionErrors.requiresUserReview;
export const normalizationFailed = IngestionErrors.normalizationFailed;
export const calculationFailed = IngestionErrors.calculationFailed;
export const ingestionFailed = IngestionErrors.ingestionFailed;
`;
fs.writeFileSync('src/services/ingestion/errors.ts', content + additionalExports, 'utf8');
console.log('Done');