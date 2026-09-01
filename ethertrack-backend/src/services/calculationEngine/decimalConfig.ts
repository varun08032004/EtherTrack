import Decimal from 'decimal.js';

/**
 * Centralized Decimal.js Configuration for EtherTrack Calculation Engine
 * 
 * This module provides the single authoritative Decimal configuration
 * used across all calculation-critical paths.
 * 
 * Configuration rationale:
 * - precision: 50 digits - sufficient for all carbon accounting calculations
 * - rounding: ROUND_HALF_EVEN (Banker's rounding) - minimizes bias in repeated calculations
 * - toExpNeg/pos: -100 to 100 - handles very small and very large values without scientific notation
 * - crypto: false - deterministic, not using crypto random
 */

// Decimal.js configuration object
export const DECIMAL_CONFIG = {
  precision: 50,
  rounding: Decimal.ROUND_HALF_EVEN,
  toExpNeg: -100,
  toExpPos: 100,
  minE: -100,
  maxE: 100,
  crypto: false,
  modulo: Decimal.ROUND_HALF_EVEN,
};

/**
 * Apply the centralized Decimal configuration globally.
 * Call this once at application startup.
 */
export function configureDecimal(): void {
  Decimal.set(DECIMAL_CONFIG);
}

/**
 * Create a Decimal instance with the centralized configuration.
 * Use this instead of `new Decimal(value)` in all calculation paths.
 * 
 * @param value - The value to convert to Decimal
 * @returns Decimal instance with centralized config
 */
export function createDecimal(value: string | number | Decimal): Decimal {
  return new Decimal(value);
}

/**
 * Precision boundaries for different calculation stages
 */
export const PrecisionPolicy = {
  // Full precision for internal arithmetic (uses configured 50 digits)
  INTERNAL: 50,
  
  // Unit conversion: full precision maintained
  UNIT_CONVERSION: 50,
  
  // Factor application: full precision maintained
  FACTOR_APPLICATION: 50,
  
  // Intermediate formula steps: full precision maintained
  INTERMEDIATE: 50,
  
  // Final storage: 6 decimal places for database NUMERIC columns
  STORAGE: 6,
  
  // Reporting/display: configurable, default 3
  REPORTING: 3,
  
  // Uncertainty values: 2 decimal places
  UNCERTAINTY: 2,
} as const;

/**
 * Rounding mode constants
 */
export const RoundingMode = {
  BANKERS: Decimal.ROUND_HALF_EVEN,
  HALF_UP: Decimal.ROUND_HALF_UP,
  HALF_DOWN: Decimal.ROUND_HALF_DOWN,
  FLOOR: Decimal.ROUND_FLOOR,
  CEIL: Decimal.ROUND_CEIL,
  TRUNC: Decimal.ROUND_DOWN,
} as const;

/**
 * Round a Decimal to the specified precision using banker's rounding.
 * Use this ONLY at explicit output/storage boundaries.
 * 
 * @param value - Decimal value to round
 * @param precision - Number of decimal places (default: STORAGE = 6)
 * @returns New Decimal rounded to specified precision
 */
export function roundToPrecision(value: Decimal, precision: number = PrecisionPolicy.STORAGE): Decimal {
  return value.toDecimalPlaces(precision, RoundingMode.BANKERS);
}

/**
 * Round to storage precision (6 decimal places).
 * Use for database persistence.
 */
export function roundForStorage(value: Decimal): Decimal {
  return roundToPrecision(value, PrecisionPolicy.STORAGE);
}

/**
 * Round for reporting/display (3 decimal places by default).
 */
export function roundForReporting(value: Decimal, precision: number = PrecisionPolicy.REPORTING): Decimal {
  return roundToPrecision(value, precision);
}

/**
 * Round uncertainty values (2 decimal places).
 */
export function roundUncertainty(value: Decimal): Decimal {
  return roundToPrecision(value, PrecisionPolicy.UNCERTAINTY);
}

/**
 * Compare two Decimals for equality within storage precision.
 * Use for deterministic hash comparisons.
 */
export function decimalsEqualAtStoragePrecision(a: Decimal, b: Decimal): boolean {
  return roundForStorage(a).equals(roundForStorage(b));
}

/**
 * Verify Decimal configuration is applied correctly.
 * Use in tests to ensure configuration is active.
 */
export function verifyDecimalConfig(): boolean {
  return (
    Decimal.precision === DECIMAL_CONFIG.precision &&
    Decimal.rounding === DECIMAL_CONFIG.rounding &&
    Decimal.toExpNeg === DECIMAL_CONFIG.toExpNeg &&
    Decimal.toExpPos === DECIMAL_CONFIG.toExpPos
  );
}

// Apply configuration on module load
configureDecimal();

export { Decimal };