/**
 * ============================================================
 * ML INGESTION - DOCUMENT CLASSIFIER MODEL
 * ============================================================
 * 
 * Learned document type classifier using TF-IDF + Logistic Regression.
 * Replaces heuristic keyword-based document classification.
 * ============================================================
 */

import {
  MLModelInput,
  MLModelOutput,
  MLModelMetadata,
  MLInferenceResult,
  MLTrainingData,
  MLTrainingConfig,
  MLTrainingResult,
  MLModelArtifact,
  MLModelType,
} from './mlTypes';
import { safeQuery as query } from '../../db/pool';
import { createHash } from 'crypto';

interface TFIDFVectorizer {
  vocabulary: Map<string, number>;
  idf: Float32Array;
  ngramRange: [number, number];
  maxFeatures: number;
}

interface LogisticRegressionModel {
  weights: Float32Array;
  intercept: Float32Array;
  classes: string[];
  featureNames: string[];
}

export class DocumentClassifierML {
  private vectorizer: TFIDFVectorizer | null = null;
  private model: LogisticRegressionModel | null = null;
  private metadata: MLModelMetadata | null = null;
  private initialized = false;
  private temperature = 1.0;

  async initialize(artifact?: any): Promise<void> {
    if (artifact) {
      this.loadArtifact(artifact);
    } else {
      await this.loadLatestModel();
    }
    
    if (!this.vectorizer || !this.model) {
      await this.createDefaultModel();
    }
    
    this.initialized = true;
  }

  private async loadLatestModel(): Promise<void> {
    try {
      const { rows } = await query(
        `SELECT id, model_name, model_version, model_type, metadata, artifact_path
         FROM ml_model_registry
         WHERE model_type = 'document_classification' AND status = 'deployed'
         ORDER BY deployed_at DESC
         LIMIT 1`
      );
      
      if (rows.length > 0) {
        const row = rows[0];
        this.metadata = row.metadata;
        if (row.artifact_path) {
          await this.loadArtifactFromPath(row.artifact_path);
        }
      }
    } catch (error) {
      console.warn('[DocumentClassifierML] Could not load model from database:', error);
    }
  }

  private async loadArtifactFromPath(path: string): Promise<void> {
    try {
      const fs = await import('fs');
      const data = fs.readFileSync(path);
      const artifact = JSON.parse(data.toString());
      this.loadArtifact(artifact);
    } catch (error) {
      console.warn('[DocumentClassifierML] Could not load artifact from path:', error);
    }
  }

  private loadArtifact(artifact: any): void {
    // artifact.vocabulary is Array<[string, number]> from Array.from(vocabulary.entries())
    const vocabEntries = Array.isArray(artifact.vocabulary[0]) 
      ? artifact.vocabulary 
      : artifact.vocabulary.map((v: string, i: number) => [v, i] as [string, number]);
    this.vectorizer = {
      vocabulary: new Map(vocabEntries),
      idf: artifact.idf,
      ngramRange: [1, 2],
      maxFeatures: vocabEntries.length,
    };
    
    // Load calibration temperature if available
    this.temperature = artifact.metadata?.calibrationTemperature || 1.0;
    
    this.model = {
      weights: artifact.weights,
      intercept: artifact.intercept,
      classes: artifact.classLabels,
      featureNames: artifact.featureNames,
    };
    
    this.metadata = artifact.metadata;
    this.initialized = true;
  }

  private async createDefaultModel(): Promise<void> {
    const defaultVocab = [
      'electricity', 'power', 'energy', 'utility', 'bill', 'consumption', 'units', 'kwh', 'mwh',
      'discom', 'consumer', 'meter', 'reading', 'contract', 'demand', 'billing', 'period',
      'fuel', 'diesel', 'petrol', 'gasoline', 'hsd', 'lpg', 'cng', 'png', 'furnace', 'oil',
      'coal', 'steam', 'thermal', 'biomass', 'litre', 'liter', 'litre', 'kl', 'mt', 'tonne',
      'freight', 'transport', 'logistics', 'shipment', 'courier', 'lorry', 'receipt', 'consignment',
      'travel', 'flight', 'air', 'hotel', 'rail', 'train', 'business', 'passenger',
      'waste', 'landfill', 'recycling', 'incineration', 'hazardous', 'manifest',
      'refrigerant', 'r410a', 'r22', 'r32', 'hvac', 'gas', 'top-up',
      'purchase', 'procurement', 'supplier', 'invoice', 'office', 'supplies', 'raw', 'materials',
      'gst', 'tax', 'cgst', 'sgst', 'igst', 'hsn', 'sac', 'gstin',
      'meter', 'number', 'contract', 'demand', 'billing', 'period', 'reading',
      'payment', 'due', 'bank', 'ifsc', 'account', 'contact', 'phone', 'email',
      'address', 'pin', 'code', 'state', 'contact', 'terms', 'conditions',
    ];

    this.vectorizer = {
      vocabulary: new Map(defaultVocab.map((v, i) => [v, i])),
      idf: new Float32Array(defaultVocab.length).fill(1.0),
      ngramRange: [1, 2],
      maxFeatures: defaultVocab.length,
    };

    const classes = [
      'ELECTRICITY_BILL',
      'FUEL_INVOICE',
      'FREIGHT_INVOICE',
      'TRAVEL_DOCUMENT',
      'WASTE_MANIFEST',
      'PURCHASE_INVOICE',
      'GST_INVOICE',
      'PRODUCTION_REPORT',
      'ERP_EXPORT',
      'BANK_STATEMENT',
      'UNKNOWN',
      'MULTI_ACTIVITY_DOCUMENT',
    ];

    this.model = {
      weights: new Float32Array(classes.length * defaultVocab.length).fill(0),
      intercept: new Float32Array(classes.length).fill(0),
      classes,
      featureNames: defaultVocab,
    };

    this.setDefaultWeights();
    this.metadata = {
      modelName: 'carbon_document_classifier',
      modelVersion: '1.0.0-default',
      modelType: 'document_classification',
      taskType: 'classification',
      trainingDatasetVersion: 'synthetic-v1',
      featureVersion: 'tfidf-v1',
      trainingTimestamp: new Date().toISOString(),
      evaluationMetrics: { accuracy: 0.0, macroF1: 0.0, perClassF1: {} },
      artifactHash: 'default',
      hyperparameters: { algorithm: 'tfidf_logistic', C: 1.0, maxIter: 100 },
      trainingExamples: 0,
      validationExamples: 0,
      classes,
    };
  }

  private setDefaultWeights(): void {
    if (!this.model || !this.vectorizer) return;

    const keywordWeights: Record<string, Record<string, number>> = {
      ELECTRICITY_BILL: { 
        electricity: 5, power: 4, energy: 4, utility: 4, bill: 3, consumption: 5, units: 5, kwh: 5, mwh: 4,
        discom: 5, consumer: 4, meter: 4, reading: 4, contract: 3, demand: 3, billing: 3, period: 3,
        energy: 3, charges: 3, duty: 3, surcharge: 3, discom: 5, meter: 4, consumer: 4,
        tneb: 5, mseb: 5, bseb: 5, dgvcl: 5, mgvcl: 5, pgvcl: 5, uppcl: 5, hpseb: 5,
        kseb: 5, apdiscom: 5, tsdiscom: 5, cesc: 5, bescom: 5, mescom: 5, hescom: 5,
        gvp: 5, tpddl: 5, byd: 5, ndpl: 5, mahadiscom: 5, torrent: 5, adani: 5,
      },
      FUEL_INVOICE: {
        diesel: 5, petrol: 5, gasoline: 5, fuel: 5, hsd: 5, 'high speed': 5,
        lpg: 5, 'liquefied petroleum': 5, cng: 5, png: 5, 'compressed natural': 5,
        furnace: 4, oil: 4, lshs: 4, kerosene: 4, coal: 4, biomass: 4,
        litre: 4, liter: 4, litres: 4, liters: 4, kl: 4, mt: 4, tonne: 4, kg: 4,
        gcv: 4, ncv: 4, calorific: 4, density: 3, rate: 3, price: 3,
        iocl: 5, bpcl: 5, hpcl: 5, reliance: 5, essar: 5, shell: 5,
        coal: 5, steam: 4, thermal: 4, gcv: 4, ash: 3, moisture: 3,
      },
      FREIGHT_INVOICE: {
        freight: 5, transport: 5, logistics: 5, shipment: 5, courier: 5,
        lorry: 5, receipt: 5, consignment: 5, waybill: 5, transporter: 5,
        vehicle: 4, weight: 4, packages: 4, charges: 4, loading: 3, unloading: 3,
        delivery: 3, dispatch: 3, origin: 4, destination: 4, distance: 4,
        consignor: 4, consignee: 4, lr: 5, gr: 4, lorry: 5,
        shipper: 4, carrier: 4, waybill: 5, bill: 4, lading: 4,
      },
      TRAVEL_DOCUMENT: {
        travel: 5, flight: 5, air: 5, airline: 5, ticket: 5, fare: 4,
        hotel: 5, stay: 5, room: 5, nights: 4, accommodation: 5,
        boarding: 5, pass: 5, pnr: 5, departure: 4, arrival: 4,
        passenger: 5, sector: 4, airport: 4, ticket: 5, baggage: 4,
        hotel: 5, hotel: 5, room: 5, charges: 4, tariff: 4,
        boarding: 5, pnr: 5, departure: 4, arrival: 4,
        sector: 4, boarding: 5, class: 4,
      },
      WASTE_MANIFEST: {
        waste: 5, manifest: 5, hazardous: 5, biomedical: 5, 'e-waste': 5,
        plastic: 5, construction: 5, industrial: 5, generator: 5,
        transporter: 5, receiver: 5, manifest: 5, number: 4,
        treatment: 5, facility: 5, disposal: 5, landfill: 5,
        incineration: 5, recycling: 5, recovery: 5,
        waste: 5, hazardous: 5, generator: 5, transporter: 5,
      },
      REFRIGERANT_DOCUMENT: {
        refrigerant: 5, gas: 5, r410a: 5, r32: 5, r22: 5, hvac: 5,
        ac: 5, service: 5, maintenance: 5, gas: 5, 'top-up': 5,
        cylinder: 5, kg: 4, refill: 5, ac: 5, service: 5,
      },
      PURCHASE_INVOICE: {
        purchase: 5, invoice: 5, order: 4, po: 4, vendor: 5, supplier: 5,
        bill: 4, supply: 4, credit: 4, note: 4, debit: 4,
        item: 4, description: 4, quantity: 4, rate: 4, amount: 4, total: 4,
        terms: 4, payment: 4, delivery: 4, date: 4, dispatch: 4,
      },
      GST_INVOICE: {
        gst: 5, invoice: 5, tax: 5, gstin: 5, hsnc: 5, sac: 5,
        place: 4, supply: 4, reverse: 4, charge: 4, rcms: 4,
        'e-way': 5, eway: 5, bill: 4, state: 4, code: 4,
        central: 4, integrated: 4, taxable: 4, value: 4, amount: 4,
        total: 4, invoice: 5, value: 4,
      },
      UNKNOWN: {},
    };

    for (const [activity, keywords] of Object.entries(keywordWeights)) {
      const classIdx = this.model!.classes.indexOf(activity);
      if (classIdx === -1) continue;
      
      for (const [keyword, weight] of Object.entries(keywords)) {
        const featureIdx = this.vectorizer!.vocabulary.get(keyword.toLowerCase());
        if (featureIdx !== undefined) {
          this.model!.weights[classIdx * this.model!.featureNames.length + featureIdx] = weight;
        }
      }
      this.model!.intercept[classIdx] = 1.0;
    }
  }

  private async vectorize(input: MLModelInput): Promise<Float32Array> {
    if (!this.vectorizer) throw new Error('Vectorizer not initialized');
    
    const text = this.buildText(input).toLowerCase();
    const features = new Float32Array(this.vectorizer.maxFeatures);
    
    const ngrams = this.extractNgrams(text, this.vectorizer.ngramRange);
    const tf = new Map<number, number>();
    
    for (const ngram of ngrams) {
      const idx = this.vectorizer!.vocabulary.get(ngram);
      if (idx !== undefined) tf.set(idx, (tf.get(idx) || 0) + 1);
    }
    
    for (const [idx, count] of tf) {
      const tfValue = count / ngrams.length;
      const idfValue = this.vectorizer!.idf[idx];
      features[idx] = tfValue * idfValue;
    }
    
    let norm = 0;
    for (let i = 0; i < features.length; i++) norm += features[i] * features[i];
    norm = Math.sqrt(norm);
    if (norm > 0) for (let i = 0; i < features.length; i++) features[i] /= norm;
    
    return features;
  }

  private buildText(input: MLModelInput): string {
    const parts: string[] = [];
    if (input.description) parts.push(input.description);
    if (input.supplier) parts.push(input.supplier);
    if (input.documentContext) parts.push(input.documentContext);
    if (input.unit) parts.push(input.unit);
    if (input.quantity !== undefined) parts.push(String(input.quantity));
    if (input.documentType) parts.push(input.documentType);
    if (input.geography) parts.push(input.geography);
    return parts.join(' ');
  }

  private extractNgrams(text: string, range: [number, number]): string[] {
    const tokens = text.split(/\s+/).filter(t => t.length > 0);
    const ngrams: string[] = [];
    for (let n = range[0]; n <= range[1]; n++) {
      for (let i = 0; i <= tokens.length - n; i++) {
        ngrams.push(tokens.slice(i, i + n).join(' '));
      }
    }
    return ngrams;
  }

  private softmax(logits: Float32Array, temperature: number = 1.0): Float32Array {
    const maxLogit = Math.max(...logits);
    const expLogits = new Float32Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
      expLogits[i] = Math.exp((logits[i] - maxLogit) / temperature);
      sum += expLogits[i];
    }
    const probs = new Float32Array(logits.length);
    for (let i = 0; i < logits.length; i++) probs[i] = expLogits[i] / sum;
    return probs;
  }

  async predict(input: MLModelInput): Promise<{ documentType: string; confidence: number; alternatives: Array<{ documentType: string; confidence: number }> }> {
    if (!this.initialized) await this.initialize();
    if (!this.model || !this.vectorizer) throw new Error('Model not initialized');
    
    const features = await this.vectorize(input);
    const logits = new Float32Array(this.model.classes.length);
    
    for (let c = 0; c < this.model.classes.length; c++) {
      let sum = this.model.intercept[c];
      for (let f = 0; f < this.model.featureNames.length; f++) {
        sum += this.model.weights[c * this.model.featureNames.length + f] * features[f];
      }
      logits[c] = sum;
    }
    
    const probs = this.softmax(logits, this.temperature);
    const predictions = this.model.classes
      .map((cls, i) => ({ documentType: cls, confidence: probs[i] }))
      .sort((a, b) => b.confidence - a.confidence);
    
    const top = predictions[0];
    const alternatives = predictions.slice(1, 4);
    
    return { documentType: top.documentType, confidence: top.confidence, alternatives };
  }

  async predictWithLogits(input: MLModelInput): Promise<{ documentType: string; confidence: number; alternatives: Array<{ documentType: string; confidence: number }>; logits: number[] }> {
    if (!this.initialized) await this.initialize();
    if (!this.model || !this.vectorizer) throw new Error('Model not initialized');
    
    const features = await this.vectorize(input);
    const logits = new Float32Array(this.model.classes.length);
    
    for (let c = 0; c < this.model.classes.length; c++) {
      let sum = this.model.intercept[c];
      for (let f = 0; f < this.model.featureNames.length; f++) {
        sum += this.model.weights[c * this.model.featureNames.length + f] * features[f];
      }
      logits[c] = sum;
    }
    
    const probs = this.softmax(logits, this.temperature);
    const predictions = this.model.classes
      .map((cls, i) => ({ documentType: cls, confidence: probs[i] }))
      .sort((a, b) => b.confidence - a.confidence);
    
    const top = predictions[0];
    const alternatives = predictions.slice(1, 4);
    
    return { documentType: top.documentType, confidence: top.confidence, alternatives, logits: Array.from(logits) };
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    await this.createDefaultModel();
    this.initialized = true;
  }

  isReady(): boolean {
    return this.initialized && this.model !== null && this.vectorizer !== null;
  }
}

export const documentClassifierML = new DocumentClassifierML();