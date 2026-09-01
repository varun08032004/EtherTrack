import { UnitConversionService } from './unitConversionService';
import Decimal from 'decimal.js';

export interface UnitComponent {
  unit: string;
  exponent: number;
}

export interface CompoundUnit {
  numerator: UnitComponent[];
  denominator: UnitComponent[];
  raw: string;
}

export interface DimensionVector {
  ENERGY: number;
  MASS: number;
  VOLUME: number;
  DISTANCE: number;
  AREA: number;
  TIME: number;
  MONEY: number;
  QUANTITY: number;
  POWER: number;
  EMISSION_FACTOR: number;
  DENSITY: number;
  TEMPERATURE: number;
  EMISSIONS: number;
  OTHER: number;
  EMISSION_MASS: number;
  EMISSION_MASS_CO2E: number;
}

export interface ConversionResult {
  value: string;
  fromUnit: string;
  toUnit: string;
  conversion: {
    numerator: Array<{ unit: string; factor: string }>;
    denominator: Array<{ unit: string; factor: string }>;
    method: string;
  };
}

export class CompoundUnitService {
  private unitService: UnitConversionService;
  private dimensionCache: Map<string, DimensionVector> = new Map();
  private unitDimensionCache: Map<string, string> = new Map();

  private unitCodes: string[] = [];

  constructor(unitService?: UnitConversionService) {
    this.unitService = unitService || new UnitConversionService();
  }

  async initialize() {
    await this.loadUnitDimensions();
    this.unitCodes = Array.from(this.unitDimensionCache.keys()).sort((a, b) => b.length - a.length);
  }

  private async loadUnitDimensions() {
    const { Pool } = await import('pg');
    const pool = new Pool({ 
      connectionString: process.env.DATABASE_URL, 
      ssl: { rejectUnauthorized: false } 
    });
    
    const { rows } = await pool.query('SELECT unit_code, dimension FROM units WHERE is_active = TRUE');
    for (const r of rows) {
      this.unitDimensionCache.set(r.unit_code, r.dimension);
    }
    await pool.end();
  }

  private getUnitDimension(unitCode: string): string | null {
    return this.unitDimensionCache.get(unitCode) || null;
  }

  parseCompoundUnit(unitString: string): CompoundUnit {
    const normalized = unitString.trim().replace(/\s+/g, '');
    if (!normalized) {
      throw new Error('Empty unit string');
    }

    const parts = this.splitByDivision(normalized);
    if (parts.length > 2) {
      throw new Error(`Too many division operators in unit: ${unitString}`);
    }

    const numeratorStr = parts[0];
    const denominatorStr = parts[1] || '';

    const numerator = this.parseUnitProduct(numeratorStr);
    const denominator = this.parseUnitProduct(denominatorStr);

    return {
      numerator,
      denominator,
      raw: unitString
    };
  }

  private splitByDivision(str: string): string[] {
    const parts: string[] = [];
    let current = '';
    let parenDepth = 0;
    
    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      if (char === '(') {
        parenDepth++;
        current += char;
      } else if (char === ')') {
        parenDepth--;
        current += char;
      } else if (char === '/' && parenDepth === 0) {
        parts.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    parts.push(current);
    return parts;
  }

  private parseUnitProduct(str: string): UnitComponent[] {
    if (!str) return [];
    
    const components: UnitComponent[] = [];
    let i = 0;
    
    while (i < str.length) {
      let matched = false;
      
      for (const code of this.unitCodes) {
        if (str.startsWith(code, i)) {
          let unit = code;
          i += code.length;
          
          let exponent = 1;
          
          if (i < str.length && str[i] === '^') {
            i++;
            let expStr = '';
            while (i < str.length && /[\d\-]/.test(str[i])) {
              expStr += str[i];
              i++;
            }
            const parsedExp = parseInt(expStr);
            exponent = isNaN(parsedExp) ? 1 : parsedExp;
          } else if (i < str.length && /\d/.test(str[i])) {
            let expStr = '';
            while (i < str.length && /\d/.test(str[i])) {
              expStr += str[i];
              i++;
            }
            const parsedExp = parseInt(expStr);
            exponent = isNaN(parsedExp) ? 1 : parsedExp;
          }
          
          components.push({ unit, exponent });
          matched = true;
          break;
        }
      }
      
      if (!matched) {
        throw new Error(`Unknown unit at position ${i} in "${str}". Known units: ${this.unitCodes.slice(0, 10).join(', ')}...`);
      }
      
      if (i < str.length) {
        const nextChar = str[i];
        if (nextChar === '·' || nextChar === '*' || nextChar === '-') {
          i++;
        }
      }
    }
    
    return this.mergeSameUnits(components);
  }

  private mergeSameUnits(components: UnitComponent[]): UnitComponent[] {
    const map = new Map<string, number>();
    for (const c of components) {
      map.set(c.unit, (map.get(c.unit) || 0) + c.exponent);
    }
    const result: UnitComponent[] = [];
    for (const [unit, exponent] of map) {
      if (exponent !== 0) {
        result.push({ unit, exponent });
      }
    }
    return result;
  }

  toCanonicalString(compound: CompoundUnit): string {
    const numStr = this.formatProduct(compound.numerator);
    const denStr = this.formatProduct(compound.denominator);
    
    if (!denStr) return numStr || '1';
    if (!numStr) return `1/${denStr}`;
    return `${numStr}/${denStr}`;
  }

  private formatProduct(components: UnitComponent[]): string {
    if (!components.length) return '';
    return components
      .map(c => c.exponent === 1 ? c.unit : `${c.unit}^${c.exponent}`)
      .join('·');
  }

  async getDimensionVector(compound: CompoundUnit): Promise<DimensionVector> {
    const cacheKey = this.toCanonicalString(compound);
    if (this.dimensionCache.has(cacheKey)) {
      return this.dimensionCache.get(cacheKey)!;
    }

    const vector: DimensionVector = {
      ENERGY: 0, MASS: 0, VOLUME: 0, DISTANCE: 0, AREA: 0, TIME: 0,
      MONEY: 0, QUANTITY: 0, POWER: 0, EMISSION_FACTOR: 0, DENSITY: 0,
      TEMPERATURE: 0, EMISSIONS: 0, OTHER: 0, EMISSION_MASS: 0, EMISSION_MASS_CO2E: 0
    };

    for (const comp of compound.numerator) {
      const dim = this.getUnitDimension(comp.unit);
      if (dim && vector[dim as keyof DimensionVector] !== undefined) {
        (vector[dim as keyof DimensionVector] as number) += comp.exponent;
      }
    }

    for (const comp of compound.denominator) {
      const dim = this.getUnitDimension(comp.unit);
      if (dim && vector[dim as keyof DimensionVector] !== undefined) {
        (vector[dim as keyof DimensionVector] as number) -= comp.exponent;
      }
    }

    this.dimensionCache.set(cacheKey, vector);
    return vector;
  }

  areDimensionallyCompatible(unitA: string, unitB: string): boolean {
    const compA = this.parseCompoundUnit(unitA);
    const compB = this.parseCompoundUnit(unitB);
    const vecA = this.getDimensionVectorSync(compA);
    const vecB = this.getDimensionVectorSync(compB);

    for (const key of Object.keys(vecA) as Array<keyof DimensionVector>) {
      if (vecA[key] !== vecB[key]) return false;
    }
    return true;
  }

  private getDimensionVectorSync(compound: CompoundUnit): DimensionVector {
    const cacheKey = this.toCanonicalString(compound);
    if (this.dimensionCache.has(cacheKey)) {
      return this.dimensionCache.get(cacheKey)!;
    }

    const vector: DimensionVector = {
      ENERGY: 0, MASS: 0, VOLUME: 0, DISTANCE: 0, AREA: 0, TIME: 0,
      MONEY: 0, QUANTITY: 0, POWER: 0, EMISSION_FACTOR: 0, DENSITY: 0,
      TEMPERATURE: 0, EMISSIONS: 0, OTHER: 0, EMISSION_MASS: 0, EMISSION_MASS_CO2E: 0
    };

    for (const comp of compound.numerator) {
      const dim = this.getUnitDimension(comp.unit);
      if (dim && vector[dim as keyof DimensionVector] !== undefined) {
        (vector[dim as keyof DimensionVector] as number) += comp.exponent;
      }
    }

    for (const comp of compound.denominator) {
      const dim = this.getUnitDimension(comp.unit);
      if (dim && vector[dim as keyof DimensionVector] !== undefined) {
        (vector[dim as keyof DimensionVector] as number) -= comp.exponent;
      }
    }

    this.dimensionCache.set(cacheKey, vector);
    return vector;
  }

  async convertCompound(value: number | string | Decimal, fromUnit: string, toUnit: string): Promise<ConversionResult> {
    const decimalValue = new Decimal(value);
    const fromComp = this.parseCompoundUnit(fromUnit);
    const toComp = this.parseCompoundUnit(toUnit);

    if (!this.areDimensionallyCompatible(fromUnit, toUnit)) {
      throw new Error(`Dimensionally incompatible: ${fromUnit} cannot convert to ${toUnit}`);
    }

    const numFactors: Array<{ unit: string; factor: string }> = [];
    const denFactors: Array<{ unit: string; factor: string }> = [];

    let result = decimalValue;

    const allFromComponents = [
      ...fromComp.numerator.map(c => ({ ...c, position: 'num' as const })),
      ...fromComp.denominator.map(c => ({ ...c, position: 'den' as const }))
    ];

    const allToComponents = [
      ...toComp.numerator.map(c => ({ ...c, position: 'num' as const })),
      ...toComp.denominator.map(c => ({ ...c, position: 'den' as const }))
    ];

    for (const fromCompUnit of allFromComponents) {
      const fromDim = this.getUnitDimension(fromCompUnit.unit);
      if (!fromDim) continue;

      const toCompUnit = allToComponents.find(c => 
        this.getUnitDimension(c.unit) === fromDim && c.exponent === fromCompUnit.exponent
      );
      
      if (toCompUnit) {
        const factor = await this.unitService.convert({ 
          value: 1, 
          fromUnit: fromCompUnit.unit, 
          toUnit: toCompUnit.unit,
          methodology: undefined,
          methodologyVersion: undefined,
          date: new Date().toISOString().split('T')[0]
        });
        const factorDecimal = new Decimal(factor.value).pow(fromCompUnit.exponent);
        
        if (fromCompUnit.position === 'num') {
          numFactors.push({ unit: fromCompUnit.unit, factor: factorDecimal.toString() });
          result = result.mul(factorDecimal);
        } else {
          denFactors.push({ unit: fromCompUnit.unit, factor: factorDecimal.toString() });
          result = result.div(factorDecimal);
        }
      }
    }

    return {
      value: result.toFixed(6),
      fromUnit,
      toUnit,
      conversion: {
        numerator: numFactors,
        denominator: denFactors,
        method: 'dimensional_compound_conversion'
      }
    };
  }

  async convertCompoundValue(value: number | string | Decimal, fromUnit: string, toUnit: string): Promise<string> {
    const result = await this.convertCompound(value, fromUnit, toUnit);
    return result.value;
  }

  simplifyCompound(compound: CompoundUnit): CompoundUnit {
    const allUnits = new Map<string, { num: number; den: number }>();

    for (const c of compound.numerator) {
      const entry = allUnits.get(c.unit) || { num: 0, den: 0 };
      entry.num += c.exponent;
      allUnits.set(c.unit, entry);
    }

    for (const c of compound.denominator) {
      const entry = allUnits.get(c.unit) || { num: 0, den: 0 };
      entry.den += c.exponent;
      allUnits.set(c.unit, entry);
    }

    const newNumerator: UnitComponent[] = [];
    const newDenominator: UnitComponent[] = [];

    for (const [unit, exp] of allUnits) {
      const net = exp.num - exp.den;
      if (net > 0) newNumerator.push({ unit, exponent: net });
      else if (net < 0) newDenominator.push({ unit, exponent: -net });
    }

    return {
      numerator: newNumerator,
      denominator: newDenominator,
      raw: this.toCanonicalString({ numerator: newNumerator, denominator: newDenominator, raw: '' })
    };
  }

  isDimensionless(compound: CompoundUnit): boolean {
    return compound.numerator.length === 0 && compound.denominator.length === 0;
  }

  async validateActivityFactorCompatibility(activityUnit: string, factorNumerator: string, factorDenominator: string): Promise<{
    compatible: boolean;
    reason?: string;
    convertedActivityUnit?: string;
  }> {
    const activityComp = this.parseCompoundUnit(activityUnit);
    const factorDenComp = this.parseCompoundUnit(factorDenominator);

    if (this.areDimensionallyCompatible(activityUnit, factorDenominator)) {
      return { compatible: true };
    }

    const activityVec = await this.getDimensionVector(activityComp);
    const factorDenVec = await this.getDimensionVector(factorDenComp);

    const diff: Partial<DimensionVector> = {};
    let hasDiff = false;
    for (const key of Object.keys(activityVec) as Array<keyof DimensionVector>) {
      if (activityVec[key] !== factorDenVec[key]) {
        diff[key] = activityVec[key] - factorDenVec[key];
        hasDiff = true;
      }
    }

    if (!hasDiff) {
      return { compatible: false, reason: 'Units have same dimensions but no conversion path' };
    }

    return { 
      compatible: false, 
      reason: `Dimensional mismatch: activity=${activityUnit}, factor denominator=${factorDenominator}` 
    };
  }
}

export default CompoundUnitService;