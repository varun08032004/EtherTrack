import { Pool } from 'pg';
import 'dotenv/config';
import { Decimal, createDecimal, roundForStorage, PrecisionPolicy, RoundingMode, verifyDecimalConfig } from './calculationEngine/decimalConfig';
import { CompoundUnitService } from './compoundUnitService';

export interface ConversionOptions {
  methodology?: string;
  methodologyVersion?: string;
  date?: string; // YYYY-MM-DD
}

export interface ConvertParams {
  value: number | string | Decimal;
  fromUnit: string;
  toUnit: string;
  methodology?: string;
  methodologyVersion?: string;
  date?: string;
}

class UnitConversionService {
  private pool: Pool;
  private cache: Map<string, any>;

  constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    });
    this.cache = new Map();
  }

  /**
   * Convert a value from one unit to another
   * @param {Object} params
   * @param {number|string|Decimal} params.value - The value to convert
   * @param {string} params.fromUnit - Source unit code (e.g., 'kWh')
   * @param {string} params.toUnit - Target unit code (e.g., 'MWh')
   * @param {string} [params.methodology] - Optional methodology context (template code)
   * @param {string} [params.methodologyVersion] - Optional methodology version
   * @param {string} [params.date] - Date for point-in-time resolution (YYYY-MM-DD)
   * @returns {Promise<Object>} Conversion result with value, units, and provenance
   */
  async convert({ value, fromUnit, toUnit, methodology, methodologyVersion, date }: ConvertParams) {
    // Use Decimal for precision
    const decimalValue = new Decimal(value);
    
    // If same unit, return as-is
    if (fromUnit === toUnit) {
      return this.buildResult(decimalValue, fromUnit, toUnit, {
        multiplier: new Decimal(1),
        offset_value: new Decimal(0),
        from_unit_code: fromUnit,
        to_unit_code: toUnit,
        conversion_id: null,
        methodology_template_code: null,
        methodology_version: null,
        source: 'IDENTITY',
        source_version: null,
        source_document_url: null,
        uncertainty_pct: '0',
        quality_rating: 'EXACT'
      });
    }

    const options: ConversionOptions = { methodology, methodologyVersion, date };

    // Try to find direct conversion
    let conversion = await this.findConversion(fromUnit, toUnit, options);
    
    if (!conversion) {
      // Try reverse conversion
      const reverseConversion = await this.findConversion(toUnit, fromUnit, options);
      if (reverseConversion) {
        // Invert the conversion
        const inverted = this.invertConversion(reverseConversion);
        return this.applyConversion(decimalValue, fromUnit, toUnit, inverted);
      }
      
      // Try to find path through base units
      const path = await this.findConversionPath(fromUnit, toUnit, options);
      if (path) {
        return this.applyConversionPath(decimalValue, path, options);
      }

      throw new Error(`No conversion path found from ${fromUnit} to ${toUnit}`);
    }

    // Use the forward conversion
    return this.applyConversion(decimalValue, fromUnit, toUnit, conversion);
  }

  /**
   * Find a direct conversion between two units with point-in-time resolution
   */
  async findConversion(fromUnit: string, toUnit: string, options: ConversionOptions = {}) {
    const { methodology, methodologyVersion, date } = options;
    const resolutionDate = date || new Date().toISOString().split('T')[0];
    const cacheKey = `${fromUnit}->${toUnit}@${resolutionDate}|${methodology || ''}|${methodologyVersion || ''}`;
    
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    const { rows } = await this.pool.query(`
      SELECT * FROM get_conversion_at_date($1, $2, $3, $4, $5)
    `, [fromUnit, toUnit, resolutionDate, methodology, methodologyVersion]);

    if (rows.length === 0) return null;

    const conversion: any = rows[0];
    this.cache.set(cacheKey, conversion);
    return conversion;
  }

  /**
   * Find a conversion path through base units with point-in-time resolution
   */
  async findConversionPath(fromUnit: string, toUnit: string, options: ConversionOptions = {}) {
    const { date, methodology, methodologyVersion } = options;
    const resolutionDate = date || new Date().toISOString().split('T')[0];

    // Get base units for both
    const { rows: fromUnits } = await this.pool.query(`
      SELECT unit_id, unit_code, base_unit_id, multiplier_to_base, offset_value
      FROM units
      WHERE unit_code = $1 AND is_active = TRUE
    `, [fromUnit]);

    const { rows: toUnits } = await this.pool.query(`
      SELECT unit_id, unit_code, base_unit_id, multiplier_to_base, offset_value
      FROM units
      WHERE unit_code = $1 AND is_active = TRUE
    `, [toUnit]);

    if (fromUnits.length === 0 || toUnits.length === 0) {
      return null;
    }

    const from = fromUnits[0];
    const to = toUnits[0];

    // If they share the same base unit (both reference same base unit)
    if (from.base_unit_id && from.base_unit_id === to.base_unit_id) {
      return [{
        from_unit: from.unit_code,
        to_unit: to.unit_code,
        multiplier: new Decimal(to.multiplier_to_base).div(from.multiplier_to_base),
        offset: new Decimal(to.offset_value).minus(from.offset_value)
      }];
    }

    // If from is base unit and to references it
    if (!from.base_unit_id && to.base_unit_id && to.base_unit_id === from.unit_id) {
      return [{
        from_unit: from.unit_code,
        to_unit: to.unit_code,
        multiplier: new Decimal(1).div(to.multiplier_to_base),
        offset: new Decimal(0).minus(to.offset_value).div(to.multiplier_to_base)
      }];
    }

    // If to is base unit and from references it
    if (!to.base_unit_id && from.base_unit_id && from.base_unit_id === to.unit_id) {
      return [{
        from_unit: from.unit_code,
        to_unit: to.unit_code,
        multiplier: from.multiplier_to_base,
        offset: from.offset_value
      }];
    }

    // If both are base units, check for direct conversion in unit_conversions table at the resolution date
    if (!from.base_unit_id && !to.base_unit_id) {
      const conversion = await this.findConversion(from.unit_code, to.unit_code, options);
      if (conversion) {
        return [{
          from_unit: from.unit_code,
          to_unit: to.unit_code,
          multiplier: new Decimal(conversion.multiplier),
          offset: new Decimal(conversion.offset_value)
        }];
      }
    }

    return null;
  }

  /**
   * Invert a conversion (for reverse direction)
   */
  invertConversion(conversion: any) {
    const multiplier = new Decimal(1).div(conversion.multiplier);
    const offset = new Decimal(0).minus(conversion.offset_value).mul(multiplier);
    return {
      ...conversion,
      multiplier,
      offset_value: offset
    };
  }

  /**
   * Apply a single conversion
   */
  applyConversion(value: Decimal, fromUnit: string, toUnit: string, conversion: any) {
    const result = value.mul(conversion.multiplier).plus(conversion.offset_value);
    return this.buildResult(result, fromUnit, toUnit, conversion);
  }

  /**
   * Apply a chain of conversions
   */
  applyConversionPath(value: Decimal, path: any[], options: ConversionOptions = {}) {
    let result = value;
    for (const step of path) {
      result = result.mul(step.multiplier).plus(step.offset);
    }
    const totalMultiplier = path.reduce((acc: Decimal, step: any) => acc.mul(step.multiplier), new Decimal(1));
    const totalOffset = path.reduce((acc: Decimal, step: any) => acc.mul(step.multiplier).plus(step.offset), new Decimal(0));
    return this.buildResult(result, path[0].from_unit, path[path.length - 1].to_unit, {
      multiplier: totalMultiplier,
      offset_value: totalOffset,
      from_unit_code: path[0].from_unit,
      to_unit_code: path[path.length - 1].to_unit,
      conversion_id: null,
      version: 'BASE_UNIT_PATH',
      methodology_template_code: null,
      methodology_version: null,
      source: 'BASE_UNIT_DERIVATION',
      source_version: null,
      source_document_url: null,
      uncertainty_pct: '0',
      quality_rating: 'EXACT'
    });
  }

  /**
   * Build result object with full provenance
   * Uses centralized Decimal configuration with banker's rounding at storage precision
   */
  buildResult(value: Decimal, fromUnit: string, toUnit: string, conversion: any) {
    // Apply storage rounding (6 decimal places, banker's rounding) ONLY at output boundary
    const roundedValue = roundForStorage(value);
    
    return {
      value: roundedValue.toString(),
      fromUnit,
      toUnit,
      conversion: {
        multiplier: conversion.multiplier.toString(),
        offset: conversion.offset_value.toString(),
        fromUnit: conversion.from_unit_code || conversion.from_unit,
        toUnit: conversion.to_unit_code || conversion.to_unit,
        conversionId: conversion.conversion_id,
        version: conversion.version,
        methodology: conversion.methodology_template_code,
        methodologyVersion: conversion.methodology_version,
        source: conversion.source,
        sourceVersion: conversion.source_version,
        uncertaintyPct: conversion.uncertainty_pct,
        qualityRating: conversion.quality_rating
      }
    };
  }

  /**
   * Normalize a unit code to its canonical form
   */
  async normalizeUnit(unitCode: string) {
    // Check if it's a direct unit
    const { rows: units } = await this.pool.query(
      'SELECT unit_id, unit_code, base_unit_id, multiplier_to_base, offset_value FROM units WHERE unit_code = $1 AND is_active = TRUE',
      [unitCode]
    );

    if (units.length > 0) {
      return {
        unit_id: units[0].unit_id,
        unit_code: units[0].unit_code,
        base_unit_id: units[0].base_unit_id,
        multiplier_to_base: units[0].multiplier_to_base,
        offset_value: units[0].offset_value
      };
    }

    // Check aliases
    const { rows: aliases } = await this.pool.query(
      `SELECT u.unit_id, u.unit_code, u.base_unit_id, u.multiplier_to_base, u.offset_value
       FROM units u
       JOIN unit_aliases ua ON u.unit_id = ua.unit_id
       WHERE ua.alias = $1 AND u.is_active = TRUE`,
      [unitCode]
    );

    if (aliases.length > 0) {
      return {
        unit_id: aliases[0].unit_id,
        unit_code: aliases[0].unit_code,
        base_unit_id: aliases[0].base_unit_id,
        multiplier_to_base: aliases[0].multiplier_to_base,
        offset_value: aliases[0].offset_value
      };
    }

    return null;
  }

  /**
   * Get unit by ID
   */
  async getUnitById(unitId: string) {
    const { rows } = await this.pool.query(
      'SELECT unit_id, unit_code, base_unit_id, multiplier_to_base, offset_value FROM units WHERE unit_id = $1 AND is_active = TRUE',
      [unitId]
    );
    return rows[0] || null;
  }

  /**
   * Initialize the service (load reference data, etc.)
   */
  async initialize(): Promise<void> {
    // Pre-load common units or perform any async initialization
    // For now, just ensure the pool is connected
    try {
      await this.pool.query('SELECT 1');
    } catch (error) {
      console.warn('UnitConversionService: Database connection test failed:', error.message);
    }
  }

  /**
   * Clear cache (useful for testing or after migrations)
   */
  clearCache() {
    this.cache.clear();
  }
}

export { UnitConversionService, CompoundUnitService };
export default UnitConversionService;