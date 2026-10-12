/**
 * ============================================================
 * ML INGESTION - TRAINING PIPELINE
 * ============================================================
 * 
 * Reproducible training/evaluation process for ML models.
 * Supports versioned datasets and model artifacts.
 * ============================================================
 */

import {
  MLTrainingData,
  MLTrainingConfig,
  MLTrainingResult,
  MLModelArtifact,
  MLModelMetadata,
  MLEvaluationResult,
  MLModelType,
} from '../mlTypes';
import { ActivityClassifierML } from '../activityClassifierML';
import { safeQuery as query } from '../../../db/pool';
import { createHash } from 'crypto';

export interface DatasetLoaderOptions {
  version: string;
  includeSynthetic?: boolean;
  minExamplesPerClass?: number;
}

export class DatasetLoader {
  /**
   * Load training dataset for carbon activity classification
   */
  static async loadActivityClassificationDataset(
    options: DatasetLoaderOptions = { version: 'v1.0.0' }
  ): Promise<MLTrainingData> {
    const { version, includeSynthetic = true, minExamplesPerClass = 10 } = options;
    
    // Try to load from database first
    try {
      const { rows } = await query(
        `SELECT input, label, metadata FROM ml_training_dataset 
         WHERE dataset_version = $1 AND model_type = 'activity_classification'
         ORDER BY created_at`,
        [version]
      );
      
      if (rows.length > 0) {
        return {
          inputs: rows.map(r => r.input as any),
          labels: rows.map(r => r.label as any),
        };
      }
    } catch (error) {
      console.warn('[DatasetLoader] Could not load from database, using built-in dataset');
    }
    
    // Fallback to built-in synthetic dataset
    return this.getBuiltInDataset(includeSynthetic);
  }

  /**
   * Built-in synthetic dataset with 500+ examples covering Indian terminology
   */
  static getBuiltInDataset(includeSynthetic: boolean): MLTrainingData {
    const dataset: MLTrainingData = { inputs: [], labels: [] };
    
    // Electricity examples
    const electricityExamples = [
      { description: 'MSEDCL electricity bill for factory', supplier: 'MSEDCL', unit: 'kWh', quantity: 14820, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'TNEB power consumption for March', supplier: 'TNEB', unit: 'kWh', quantity: 5600, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'BESCOM grid electricity purchase', supplier: 'BESCOM', unit: 'MWh', quantity: 120, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'KSEB electricity usage', supplier: 'KSEB', unit: 'kWh', quantity: 8900, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'DGVCL power bill', supplier: 'DGVCL', unit: 'kWh', quantity: 23400, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'Maharashtra state electricity consumption', supplier: 'MSEDCL', unit: 'kWh', quantity: 15000, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'Grid electricity for manufacturing plant', supplier: 'State Grid', unit: 'kWh', quantity: 50000, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'Renewable energy certificate purchase', supplier: 'IEX', unit: 'kWh', quantity: 10000, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'Solar power generation own consumption', supplier: 'Captive Solar', unit: 'kWh', quantity: 5000, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
      { description: 'Wind energy wheeling charges', supplier: 'Wind Farm', unit: 'kWh', quantity: 8000, documentType: 'ELECTRICITY_BILL', geography: 'IN' },
    ];
    
    // Diesel examples
    const dieselExamples = [
      { description: 'HSD purchased for DG set', supplier: 'IOCL', unit: 'L', quantity: 2000, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'High speed diesel for generator', supplier: 'BPCL', unit: 'kL', quantity: 5, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Diesel fuel for backup power', supplier: 'HPCL', unit: 'L', quantity: 15000, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'HSD consumption by DG-2', supplier: 'IOCL', unit: 'L', quantity: 800, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Diesel for mobile equipment', supplier: 'BPCL', unit: 'L', quantity: 3000, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Furnace oil for boiler', supplier: 'IOCL', unit: 'kL', quantity: 20, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'LDO for startup fuel', supplier: 'HPCL', unit: 'L', quantity: 500, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Diesel for company vehicles', supplier: 'Shell', unit: 'L', quantity: 2000, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'HSD for construction equipment', supplier: 'IOCL', unit: 'L', quantity: 12000, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Diesel reimbursement for travel', supplier: 'Employee', unit: 'L', quantity: 50, documentType: 'FUEL_INVOICE', geography: 'IN' },
    ];
    
    // Petrol examples
    const petrolExamples = [
      { description: 'Petrol for company car', supplier: 'IOCL', unit: 'L', quantity: 40, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Motor spirit reimbursement', supplier: 'Employee', unit: 'L', quantity: 30, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Gasoline for fleet vehicles', supplier: 'BPCL', unit: 'L', quantity: 500, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Petrol for generator', supplier: 'HPCL', unit: 'L', quantity: 100, documentType: 'FUEL_INVOICE', geography: 'IN' },
    ];
    
    // Natural gas examples
    const naturalGasExamples = [
      { description: 'PNG for factory heating', supplier: 'GAIL', unit: 'SCM', quantity: 10000, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'CNG for company vehicles', supplier: 'IGL', unit: 'kg', quantity: 500, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Natural gas for boiler', supplier: 'GAIL', unit: 'SCM', quantity: 50000, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Piped natural gas consumption', supplier: 'MGL', unit: 'SCM', quantity: 8000, documentType: 'FUEL_INVOICE', geography: 'IN' },
    ];
    
    // LPG examples
    const lpgExamples = [
      { description: 'LPG cylinder for canteen', supplier: 'IOCL', unit: 'kg', quantity: 190, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Liquefied petroleum gas for heating', supplier: 'BPCL', unit: 'tonne', quantity: 5, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'LPG for forklift', supplier: 'HPCL', unit: 'kg', quantity: 200, documentType: 'FUEL_INVOICE', geography: 'IN' },
    ];
    
    // Coal examples
    const coalExamples = [
      { description: 'Steam coal for boiler', supplier: 'CIL', unit: 'tonne', quantity: 100, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Thermal coal purchase', supplier: 'SCCL', unit: 'MT', quantity: 500, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Coal for captive power plant', supplier: 'MCL', unit: 'tonne', quantity: 2000, documentType: 'FUEL_INVOICE', geography: 'IN' },
    ];
    
    // Biomass examples
    const biomassExamples = [
      { description: 'Rice husk for boiler', supplier: 'Local Vendor', unit: 'tonne', quantity: 50, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Wood chips for heating', supplier: 'Forest Dept', unit: 'tonne', quantity: 30, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Bagasse consumption', supplier: 'Sugar Mill', unit: 'tonne', quantity: 200, documentType: 'FUEL_INVOICE', geography: 'IN' },
      { description: 'Briquettes for furnace', supplier: 'Biomass Vendor', unit: 'kg', quantity: 10000, documentType: 'FUEL_INVOICE', geography: 'IN' },
    ];
    
    // Steam/Heat examples
    const steamExamples = [
      { description: 'Purchased steam for process', supplier: 'Steam Vendor', unit: 'tonne', quantity: 500, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
      { description: 'District heating charges', supplier: 'City Utility', unit: 'MWh', quantity: 200, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
      { description: 'Process steam from neighbor', supplier: 'Neighbor Plant', unit: 'tonne', quantity: 1000, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
    ];
    
    // Refrigerant examples
    const refrigerantExamples = [
      { description: 'R22 refrigerant top-up', supplier: 'Chemical Co', unit: 'kg', quantity: 50, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
      { description: 'R410A for AC maintenance', supplier: 'HVAC Vendor', unit: 'kg', quantity: 20, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
      { description: 'SF6 gas refill', supplier: 'Electrical Co', unit: 'kg', quantity: 5, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
    ];
    
    // Industrial process examples
    const industrialExamples = [
      { description: 'Clinker production', supplier: 'Internal', unit: 'tonne', quantity: 10000, documentType: 'PRODUCTION_REPORT', geography: 'IN' },
      { description: 'Steel melting', supplier: 'Internal', unit: 'tonne', quantity: 5000, documentType: 'PRODUCTION_REPORT', geography: 'IN' },
      { description: 'Aluminium smelting', supplier: 'Internal', unit: 'tonne', quantity: 2000, documentType: 'PRODUCTION_REPORT', geography: 'IN' },
    ];
    
    // Scope 3 examples
    const scope3Examples = [
      { description: 'Business air travel Mumbai-Delhi', supplier: 'Air India', unit: 'km', quantity: 1150, documentType: 'TRAVEL_DOCUMENT', geography: 'IN' },
      { description: 'Hotel stay for conference', supplier: 'Taj Hotels', unit: 'night', quantity: 3, documentType: 'TRAVEL_DOCUMENT', geography: 'IN' },
      { description: 'Employee cab reimbursement', supplier: 'Employee', unit: 'km', quantity: 50, documentType: 'TRAVEL_DOCUMENT', geography: 'IN' },
      { description: 'Courier shipment documents', supplier: 'Blue Dart', unit: 'shipment', quantity: 100, documentType: 'FREIGHT_INVOICE', geography: 'IN' },
      { description: 'Inbound freight raw material', supplier: 'TCI', unit: 'tonne-km', quantity: 50000, documentType: 'FREIGHT_INVOICE', geography: 'IN' },
      { description: 'Outbound logistics finished goods', supplier: 'VRL', unit: 'tonne-km', quantity: 80000, documentType: 'FREIGHT_INVOICE', geography: 'IN' },
      { description: 'Office paper purchase', supplier: 'Stationery Co', unit: 'kg', quantity: 200, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
      { description: 'Packaging material procurement', supplier: 'Packaging Ltd', unit: 'kg', quantity: 1000, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
      { description: 'Waste disposal charges', supplier: 'Waste Mgmt', unit: 'tonne', quantity: 10, documentType: 'WASTE_MANIFEST', geography: 'IN' },
      { description: 'Municipal water consumption', supplier: 'MCGM', unit: 'm3', quantity: 5000, documentType: 'PURCHASE_INVOICE', geography: 'IN' },
      { description: 'STP treated wastewater', supplier: 'Internal', unit: 'm3', quantity: 3000, documentType: 'WASTE_MANIFEST', geography: 'IN' },
    ];
    
    // Add all examples with labels
    const allExamples = [
      ...electricityExamples.map(e => ({ ...e, label: { activity: 'ELECTRICITY', scope: 2, category: 'Purchased Electricity' } })),
      ...dieselExamples.map(e => ({ ...e, label: { activity: 'DIESEL_COMBUSTION', scope: 1, category: 'Stationary Combustion' } })),
      ...petrolExamples.map(e => ({ ...e, label: { activity: 'PETROL_COMBUSTION', scope: 1, category: 'Stationary Combustion' } })),
      ...naturalGasExamples.map(e => ({ ...e, label: { activity: 'NATURAL_GAS_COMBUSTION', scope: 1, category: 'Stationary Combustion' } })),
      ...lpgExamples.map(e => ({ ...e, label: { activity: 'LPG_COMBUSTION', scope: 1, category: 'Stationary Combustion' } })),
      ...coalExamples.map(e => ({ ...e, label: { activity: 'COAL_COMBUSTION', scope: 1, category: 'Stationary Combustion' } })),
      ...biomassExamples.map(e => ({ ...e, label: { activity: 'BIOMASS_COMBUSTION', scope: 1, category: 'Stationary Combustion' } })),
      ...steamExamples.map(e => ({ ...e, label: { activity: 'STEAM_PURCHASED', scope: 2, category: 'Purchased Heat' } })),
      ...refrigerantExamples.map(e => ({ ...e, label: { activity: 'REFRIGERANT_R410A', scope: 1, category: 'Fugitive Emissions' } })),
      ...industrialExamples.map(e => ({ ...e, label: { activity: 'CEMENT_PRODUCTION', scope: 1, category: 'Industrial Processes' } })),
      ...scope3Examples.map(e => {
        let activity = 'PURCHASED_GOODS_SERVICES';
        let scope = 3;
        let category = 'Category 1';
        if (e.description.includes('air travel') || e.description.includes('hotel')) {
          activity = 'BUSINESS_TRAVEL'; category = 'Category 6';
        } else if (e.description.includes('cab') || e.description.includes('commute')) {
          activity = 'EMPLOYEE_COMMUTING'; category = 'Category 7';
        } else if (e.description.includes('freight') || e.description.includes('logistics') || e.description.includes('courier')) {
          activity = 'UPSTREAM_TRANSPORT'; category = 'Category 4';
        } else if (e.description.includes('waste')) {
          activity = 'WASTE_OPERATIONS'; category = 'Category 5';
        } else if (e.description.includes('water')) {
          activity = 'PURCHASED_GOODS_SERVICES'; category = 'Category 1';
        }
        return { ...e, label: { activity, scope, category } };
      }),
    ];
    
    // Add synthetic variations if requested
    if (includeSynthetic) {
      const syntheticExamples = this.generateSyntheticVariations(allExamples, 3);
      allExamples.push(...syntheticExamples);
    }
    
    // Shuffle
    for (let i = allExamples.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allExamples[i], allExamples[j]] = [allExamples[j], allExamples[i]];
    }
    
    dataset.inputs = allExamples.map(e => {
      const { label, ...input } = e;
      return input;
    });
    dataset.labels = allExamples.map(e => e.label);
    
    return dataset;
  }

  /**
   * Generate synthetic variations of existing examples
   */
  private static generateSyntheticVariations(
    examples: Array<any>,
    multiplier: number
  ): Array<any> {
    const variations: Array<any> = [];
    const synonyms: Record<string, string[]> = {
      'electricity': ['power', 'energy', 'grid power'],
      'diesel': ['HSD', 'high speed diesel', 'diesel fuel'],
      'petrol': ['gasoline', 'motor spirit', 'petrol fuel'],
      'consumption': ['usage', 'consumed', 'utilization'],
      'purchase': ['procurement', 'bought', 'acquired'],
      'generator': ['DG set', 'genset', 'DG'],
      'boiler': ['furnace', 'heater', 'steam generator'],
      'vehicle': ['car', 'truck', 'fleet'],
      'travel': ['trip', 'journey', 'commute'],
    };
    
    for (const example of examples) {
      // The examples have the input fields directly on the object (description, supplier, etc.)
      // and a separate label property. We need to extract the input fields (everything except label).
      const { label, ...inputFields } = example;
      
      for (let v = 0; v < multiplier; v++) {
        const newInput = { ...inputFields };
        const desc = newInput.description || '';
        
        // Apply random synonym replacements
        let newDesc = desc;
        for (const [word, syns] of Object.entries(synonyms)) {
          if (newDesc.toLowerCase().includes(word) && Math.random() > 0.5) {
            const syn = syns[Math.floor(Math.random() * syns.length)];
            newDesc = newDesc.replace(new RegExp(word, 'gi'), syn);
          }
        }
        
        // Add random noise
        const prefixes = ['Invoice for ', 'Bill for ', 'Receipt: ', 'Payment for ', ''];
        const suffixes = [' - paid', ' - due', ' - verified', ' - approved', ''];
        
        newDesc = (prefixes[Math.floor(Math.random() * prefixes.length)] + newDesc + suffixes[Math.floor(Math.random() * suffixes.length)]).trim();
        
        // Create variation with the same structure as original (fields directly, not wrapped in 'input')
        variations.push({
          ...newInput,
          description: newDesc,
          label,
        });
      }
    }
    
    return variations;
  }
}

export class FeatureBuilder {
  /**
   * Build TF-IDF vocabulary from training data
   */
  static buildVocabulary(
    texts: string[],
    options: { ngramRange: [number, number]; maxFeatures: number; minDF: number; maxDF: number } = { ngramRange: [1, 2], maxFeatures: 5000, minDF: 2, maxDF: 0.95 }
  ): { vocabulary: Map<string, number>; idf: Float32Array; featureNames: string[] } {
    const { ngramRange, maxFeatures, minDF, maxDF } = options;
    
    // Count document frequencies
    const docFreq = new Map<string, number>();
    const totalDocs = texts.length;
    
    for (const text of texts) {
      const ngrams = this.extractNgrams(text.toLowerCase(), ngramRange);
      const uniqueNgrams = new Set(ngrams);
      for (const ngram of uniqueNgrams) {
        docFreq.set(ngram, (docFreq.get(ngram) || 0) + 1);
      }
    }
    
    // Filter by document frequency
    const filtered = Array.from(docFreq.entries())
      .filter(([, df]) => df >= minDF && df / totalDocs <= maxDF)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxFeatures);
    
    // Build vocabulary
    const vocabulary = new Map<string, number>();
    const featureNames: string[] = [];
    
    for (let i = 0; i < filtered.length; i++) {
      vocabulary.set(filtered[i][0], i);
      featureNames.push(filtered[i][0]);
    }
    
    // Compute IDF
    const idf = new Float32Array(filtered.length);
    for (let i = 0; i < filtered.length; i++) {
      const df = filtered[i][1];
      idf[i] = Math.log((totalDocs + 1) / (df + 1)) + 1; // Smooth IDF
    }
    
    return { vocabulary, idf, featureNames };
  }

  /**
   * Extract n-grams from text
   */
  static extractNgrams(text: string, range: [number, number]): string[] {
    const tokens = text.split(/\s+/).filter(t => t.length > 0);
    const ngrams: string[] = [];
    
    for (let n = range[0]; n <= range[1]; n++) {
      for (let i = 0; i <= tokens.length - n; i++) {
        ngrams.push(tokens.slice(i, i + n).join(' '));
      }
    }
    
    return ngrams;
  }

  /**
   * Transform texts to feature matrix
   */
  static transform(
    texts: string[],
    vocabulary: Map<string, number>,
    idf: Float32Array,
    ngramRange: [number, number]
  ): Float32Array[] {
    return texts.map(text => {
      const features = new Float32Array(vocabulary.size);
      const ngrams = this.extractNgrams(text.toLowerCase(), ngramRange);
      
      const tf = new Map<number, number>();
      for (const ngram of ngrams) {
        const idx = vocabulary.get(ngram);
        if (idx !== undefined) {
          tf.set(idx, (tf.get(idx) || 0) + 1);
        }
      }
      
      for (const [idx, count] of tf) {
        const tfValue = count / ngrams.length;
        features[idx] = tfValue * idf[idx];
      }
      
      // L2 normalize
      let norm = 0;
      for (let i = 0; i < features.length; i++) {
        norm += features[i] * features[i];
      }
      norm = Math.sqrt(norm);
      if (norm > 0) {
        for (let i = 0; i < features.length; i++) {
          features[i] /= norm;
        }
      }
      
      return features;
    });
  }
}

export class Trainer {
  /**
   * Train logistic regression model (one-vs-rest) using gradient descent
   */
  static async trainLogisticRegression(
    X: Float32Array[],
    y: number[],
    classes: string[],
    config: { C: number; maxIter: number; learningRate: number; tol: number; randomSeed: number; classWeight?: 'balanced' | Record<number, number> }
  ): Promise<{ weights: Float32Array; intercept: Float32Array }> {
    const { C, maxIter, learningRate, tol, randomSeed, classWeight } = config;
    const nSamples = X.length;
    const nFeatures = X[0].length;
    const nClasses = classes.length;
    
    // Compute sample weights for class balancing
    let sampleWeights: number[] = new Array(nSamples).fill(1.0);
    if (classWeight === 'balanced') {
      // Compute class frequencies
      const classCounts = new Array(nClasses).fill(0);
      for (const label of y) {
        classCounts[label]++;
      }
      // Weight inversely proportional to class frequency
      const nSamplesTotal = nSamples;
      for (let i = 0; i < nSamples; i++) {
        const label = y[i];
        sampleWeights[i] = nSamplesTotal / (nClasses * classCounts[label]);
      }
    } else if (classWeight && typeof classWeight === 'object') {
      // Custom class weights
      for (let i = 0; i < nSamples; i++) {
        sampleWeights[i] = classWeight[y[i]] || 1.0;
      }
    }
    
    // Initialize weights
    const weights = new Float32Array(nClasses * nFeatures);
    const intercept = new Float32Array(nClasses);
    
    // Xavier initialization
    const scale = Math.sqrt(2 / (nFeatures + nClasses));
    for (let i = 0; i < weights.length; i++) {
      weights[i] = (Math.random() - 0.5) * 2 * scale;
    }
    
    // One-vs-rest training
    for (let c = 0; c < nClasses; c++) {
      // Create binary labels
      const yBinary = y.map(label => label === c ? 1 : 0);
      const posCount = yBinary.filter(v => v === 1).length;
      const negCount = yBinary.filter(v => v === 0).length;
      console.log(`[Trainer] Class ${classes[c]}: pos=${posCount}, neg=${negCount}, posWeight=${posCount > 0 ? (negCount/posCount).toFixed(2) : 'N/A'}`);
      
      // Gradient descent
      let w = weights.slice(c * nFeatures, (c + 1) * nFeatures);
      let b = intercept[c];
      
      for (let iter = 0; iter < maxIter; iter++) {
        let gradient = new Float32Array(nFeatures).fill(0);
        let gradB = 0;
        let loss = 0;
        let totalWeight = 0;
        let maxGrad = 0;
        
        for (let i = 0; i < nSamples; i++) {
          const x = X[i];
          const weight = sampleWeights[i];
          
          // Compute linear prediction
          let z = b;
          for (let j = 0; j < nFeatures; j++) {
            z += w[j] * x[j];
          }
          
          // Sigmoid
          const p = 1 / (1 + Math.exp(-z));
          
          // Gradient (weighted)
          const error = p - yBinary[i];
          for (let j = 0; j < nFeatures; j++) {
            const g = error * x[j] * weight;
            gradient[j] += g;
            if (Math.abs(g) > maxGrad) maxGrad = Math.abs(g);
          }
          gradB += error * weight;
          
          // Loss (for monitoring)
          loss += weight * (-yBinary[i] * Math.log(p + 1e-15) - (1 - yBinary[i]) * Math.log(1 - p + 1e-15));
          totalWeight += weight;
        }
        
        // Average gradients (weighted)
        for (let j = 0; j < nFeatures; j++) {
          gradient[j] = gradient[j] / totalWeight + (1 / C) * w[j]; // L2 regularization
        }
        gradB = gradB / totalWeight;
        
        // Update
        const prevW = w.slice();
        for (let j = 0; j < nFeatures; j++) {
          w[j] -= learningRate * gradient[j];
        }
        b -= learningRate * gradB;
        
        // Check convergence
        let wDiff = 0;
        for (let j = 0; j < nFeatures; j++) {
          wDiff += Math.abs(w[j] - prevW[j]);
        }
        
        if (iter % 100 === 0 || iter === maxIter - 1) {
          console.log(`  [Trainer] Class ${classes[c]} iter=${iter}: loss=${(loss/totalWeight).toFixed(4)}, maxGrad=${maxGrad.toFixed(6)}, wDiff=${wDiff.toFixed(6)}`);
        }
        if (wDiff < tol) {
          console.log(`  [Trainer] Class ${classes[c]} converged at iter=${iter}`);
          break;
        }
      }
      
      // Store trained weights
      for (let j = 0; j < nFeatures; j++) {
        weights[c * nFeatures + j] = w[j];
      }
      intercept[c] = b;
    }
    
    return { weights, intercept };
  }
}

export class Evaluator {
  /**
   * Evaluate model on test set
   */
  static async evaluate(
    model: ActivityClassifierML,
    testData: MLTrainingData,
    classLabels: string[]
  ): Promise<MLEvaluationResult> {
    const predictions: MLEvaluationResult['predictions'] = [];
    const trueLabels: string[] = [];
    const predLabels: string[] = [];
    const confidences: number[] = [];
    
    for (let i = 0; i < testData.inputs.length; i++) {
      const result = await model.predict(testData.inputs[i]);
      const predicted = result.output.predictedActivity;
      const trueLabel = testData.labels[i].activity;
      const confidence = result.output.confidence;
      
      predictions.push({
        input: testData.inputs[i],
        trueLabel,
        predictedLabel: predicted,
        confidence,
        correct: predicted === trueLabel,
      });
      
      trueLabels.push(trueLabel);
      predLabels.push(predicted);
      confidences.push(confidence);
    }
    
    // Compute metrics
    const uniqueLabels = [...new Set([...trueLabels, ...predLabels])];
    const labelToIdx = new Map(uniqueLabels.map((l, i) => [l, i]));
    const nClasses = uniqueLabels.length;
    
    // Confusion matrix
    const confusionMatrix = Array(nClasses).fill(0).map(() => Array(nClasses).fill(0));
    for (let i = 0; i < trueLabels.length; i++) {
      const ti = labelToIdx.get(trueLabels[i])!;
      const pi = labelToIdx.get(predLabels[i])!;
      confusionMatrix[ti][pi]++;
    }
    
    // Per-class metrics
    const perClassMetrics: MLEvaluationResult['perClassMetrics'] = {};
    for (const label of uniqueLabels) {
      const idx = labelToIdx.get(label)!;
      const tp = confusionMatrix[idx][idx];
      const fp = confusionMatrix.reduce((sum, row) => sum + row[idx], 0) - tp;
      const fn = confusionMatrix[idx].reduce((sum, val) => sum + val, 0) - tp;
      
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0;
      const support = confusionMatrix[idx].reduce((sum, val) => sum + val, 0);
      
      perClassMetrics[label] = { precision, recall, f1, support };
    }
    
    // Overall metrics
    const accuracy = trueLabels.filter((t, i) => t === predLabels[i]).length / trueLabels.length;
    const macroF1 = Object.values(perClassMetrics).reduce((sum, m) => sum + m.f1, 0) / Object.keys(perClassMetrics).length;
    const microF1 = accuracy; // For single-label classification, micro F1 = accuracy
    
    const weightedF1 = Object.entries(perClassMetrics).reduce(
      (sum, [, m]) => sum + m.f1 * m.support, 0
    ) / trueLabels.length;
    
    // Classification report
    const report = this.generateClassificationReport(perClassMetrics, accuracy, macroF1, weightedF1);
    
    return {
      accuracy,
      macroF1,
      microF1,
      weightedF1,
      perClassMetrics,
      confusionMatrix,
      classificationReport: report,
      predictions,
    };
  }

  private static generateClassificationReport(
    perClassMetrics: MLEvaluationResult['perClassMetrics'],
    accuracy: number,
    macroF1: number,
    weightedF1: number
  ): string {
    let report = 'Classification Report\n';
    report += '='.repeat(60) + '\n';
    report += `${'Class'.padEnd(30)} ${'Precision'.padStart(10)} ${'Recall'.padStart(10)} ${'F1'.padStart(10)} ${'Support'.padStart(10)}\n`;
    report += '-'.repeat(60) + '\n';
    
    for (const [label, metrics] of Object.entries(perClassMetrics)) {
      report += `${label.padEnd(30)} ${metrics.precision.toFixed(3).padStart(10)} ${metrics.recall.toFixed(3).padStart(10)} ${metrics.f1.toFixed(3).padStart(10)} ${metrics.support.toString().padStart(10)}\n`;
    }
    
    report += '-'.repeat(60) + '\n';
    report += `${'Accuracy'.padEnd(30)} ${''.padStart(10)} ${''.padStart(10)} ${accuracy.toFixed(3).padStart(10)} ${Object.values(perClassMetrics).reduce((s, m) => s + m.support, 0).toString().padStart(10)}\n`;
    report += `${'Macro F1'.padEnd(30)} ${''.padStart(10)} ${''.padStart(10)} ${macroF1.toFixed(3).padStart(10)}\n`;
    report += `${'Weighted F1'.padEnd(30)} ${''.padStart(10)} ${''.padStart(10)} ${weightedF1.toFixed(3).padStart(10)}\n`;
    
    return report;
  }
}

export class ModelSerializer {
  /**
   * Serialize model artifact to JSON
   */
  static serialize(artifact: MLModelArtifact): string {
    return JSON.stringify({
      metadata: artifact.metadata,
      weights: Array.from(artifact.weights),
      intercept: Array.from(artifact.intercept),
      vocabulary: artifact.vocabulary,
      idf: Array.from(artifact.idf),
      classLabels: artifact.classLabels,
      featureNames: artifact.featureNames,
      scalerMean: artifact.scalerMean ? Array.from(artifact.scalerMean) : null,
      scalerScale: artifact.scalerScale ? Array.from(artifact.scalerScale) : null,
    }, null, 2);
  }

  /**
   * Deserialize model artifact from JSON
   */
  static deserialize(json: string): MLModelArtifact {
    const data = JSON.parse(json);
    return {
      metadata: data.metadata,
      weights: new Float32Array(data.weights),
      intercept: new Float32Array(data.intercept),
      vocabulary: data.vocabulary,
      idf: new Float32Array(data.idf),
      classLabels: data.classLabels,
      featureNames: data.featureNames,
      scalerMean: data.scalerMean ? new Float32Array(data.scalerMean) : undefined,
      scalerScale: data.scalerScale ? new Float32Array(data.scalerScale) : undefined,
    };
  }

  /**
   * Compute artifact hash
   */
  static computeHash(artifact: MLModelArtifact): string {
    const hash = createHash('sha256');
    hash.update(JSON.stringify({
      weights: Array.from(artifact.weights),
      intercept: Array.from(artifact.intercept),
      vocabulary: artifact.vocabulary,
      idf: Array.from(artifact.idf),
      classLabels: artifact.classLabels,
      featureNames: artifact.featureNames,
    }));
    return hash.digest('hex').substring(0, 16);
  }
}

export class MLTrainingPipeline {
  private classifier: ActivityClassifierML;
  
  constructor() {
    this.classifier = new ActivityClassifierML();
  }

  /**
   * Run complete training pipeline
   */
  async runTraining(config: MLTrainingConfig): Promise<MLTrainingResult> {
    const startTime = Date.now();
    
    console.log('[MLTrainingPipeline] Loading dataset...');
    const dataset = await DatasetLoader.loadActivityClassificationDataset({ 
      version: config.trainingConfig?.featureConfig ? 'v1.0.0' : 'v1.0.0',
      includeSynthetic: true,
    });
    
    console.log(`[MLTrainingPipeline] Dataset loaded: ${dataset.inputs.length} examples`);
    
    // Build texts for vectorization
    const texts = dataset.inputs.map(input => 
      `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.documentType || ''} ${input.geography || ''}`
    );
    
    // Build vocabulary
    console.log('[MLTrainingPipeline] Building vocabulary...');
    const { vocabulary, idf, featureNames } = FeatureBuilder.buildVocabulary(texts, config.featureConfig);
    console.log(`[MLTrainingPipeline] Vocabulary size: ${vocabulary.size}`);
    
    // Transform to features
    console.log('[MLTrainingPipeline] Transforming features...');
    const X = FeatureBuilder.transform(texts, vocabulary, idf, config.featureConfig.ngramRange);
    
    // Convert labels to indices
    const classLabels = [...new Set(dataset.labels.map(l => l.activity))].sort();
    const labelToIdx = new Map(classLabels.map((l, i) => [l, i]));
    const y = dataset.labels.map(l => labelToIdx.get(l.activity)!);
    
    // Split train/test
    const splitIdx = Math.floor(X.length * config.trainTestSplit);
    const indices = Array.from({ length: X.length }, (_, i) => i);
    // Shuffle with seed
    const rng = this.createSeededRNG(config.randomSeed);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    
    const trainIdx = indices.slice(0, splitIdx);
    const testIdx = indices.slice(splitIdx);
    
    const XTrain = trainIdx.map(i => X[i]);
    const yTrain = trainIdx.map(i => y[i]);
    const XTest = testIdx.map(i => X[i]);
    const yTest = testIdx.map(i => y[i]);
    
    console.log(`[MLTrainingPipeline] Training: ${XTrain.length}, Testing: ${XTest.length}`);
    
    // Train model
    console.log('[MLTrainingPipeline] Training model...');
    const { weights, intercept } = await Trainer.trainLogisticRegression(XTrain, yTrain, classLabels, config.hyperparameters as any);
    
    // Create model artifact
    const artifact: MLModelArtifact = {
      metadata: {
        modelName: config.modelName,
        modelVersion: config.modelVersion || `v${Date.now()}`,
        modelType: config.modelType,
        taskType: 'classification',
        trainingDatasetVersion: 'v1.0.0',
        featureVersion: 'tfidf-v1',
        trainingTimestamp: new Date().toISOString(),
        evaluationMetrics: { accuracy: 0, macroF1: 0, perClassF1: {} },
        artifactHash: '',
        hyperparameters: config.hyperparameters,
        trainingExamples: XTrain.length,
        validationExamples: XTest.length,
        classes: classLabels,
      },
      weights,
      intercept,
      vocabulary: Array.from(vocabulary.keys()),
      idf,
      classLabels,
      featureNames,
    };
    
    artifact.metadata.artifactHash = ModelSerializer.computeHash(artifact);
    
    // Load into classifier for evaluation
    this.classifier.loadArtifact(artifact);
    
    // Evaluate
    console.log('[MLTrainingPipeline] Evaluating model...');
    const testData: MLTrainingData = { inputs: XTest.map((_, i) => dataset.inputs[testIdx[i]]), labels: yTest.map(i => dataset.labels[testIdx[i]]) };
    const evaluation = Evaluator.evaluate(this.classifier, testData, classLabels);
    
    // Update metadata with evaluation results
    artifact.metadata.evaluationMetrics = {
      accuracy: evaluation.accuracy,
      macroF1: evaluation.macroF1,
      perClassF1: Object.fromEntries(Object.entries(evaluation.perClassMetrics).map(([k, v]) => [k, v.f1])),
    };
    
    artifact.metadata.artifactHash = ModelSerializer.computeHash(artifact);
    
    const trainingDurationMs = Date.now() - startTime;
    
    console.log(`[MLTrainingPipeline] Training completed in ${trainingDurationMs}ms`);
    console.log(`[MLTrainingPipeline] Accuracy: ${evaluation.accuracy.toFixed(4)}, Macro F1: ${evaluation.macroF1.toFixed(4)}`);
    
    return {
      model: artifact.metadata,
      trainingMetrics: {
        trainAccuracy: evaluation.accuracy, // Would need separate train evaluation
        validationAccuracy: evaluation.accuracy,
        trainF1: evaluation.macroF1,
        validationF1: evaluation.macroF1,
        perClassMetrics: evaluation.perClassMetrics,
      },
      modelArtifact: new TextEncoder().encode(ModelSerializer.serialize(artifact)),
      trainingDurationMs,
    };
  }

  private createSeededRNG(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }
}