/**
 * ML-based Document Classifier
 * 
 * Wraps the trained TF-IDF + Logistic Regression model for production use.
 * Replaces heuristic keyword-based classification with learned model.
 */

import { DocumentClassifierML } from '../../ml/documentClassifierML';
import { DocumentClassification, DocumentType } from './types';
import type { ExtractionStrategy, ExtractionMethod } from './types';
import * as fs from 'fs';
import * as path from 'path';

let mlClassifier: DocumentClassifierML | null = null;
let isInitialized = false;

async function getMLClassifier(): Promise<DocumentClassifierML> {
  if (mlClassifier && isInitialized) return mlClassifier;
  
  mlClassifier = new DocumentClassifierML();
  
  // Try to load latest trained artifact
  const artifactsDir = path.join(process.cwd(), 'src/services/ml/artifacts');
  const latestPath = path.join(artifactsDir, 'carbon_document_classifier_latest.json');
  
  if (fs.existsSync(latestPath)) {
    try {
      const artifactData = fs.readFileSync(latestPath, 'utf-8');
      const artifact = JSON.parse(artifactData);
      mlClassifier.loadArtifact(artifact);
      isInitialized = true;
      console.log('[MLDocumentClassifier] Loaded trained model from:', latestPath);
      return mlClassifier;
    } catch (error) {
      console.warn('[MLDocumentClassifier] Failed to load trained artifact, using default:', error);
    }
  }
  
  // Fallback to default model
  await mlClassifier.initialize();
  isInitialized = true;
  return mlClassifier;
}

interface MLClassifyOptions {
  hasText: boolean;
  fileName?: string;
}

export async function classifyDocumentML(
  textContent: string,
  mimeType: string,
  options: MLClassifyOptions
): Promise<DocumentClassification> {
  const classifier = await getMLClassifier();
  
  if (!options.hasText || textContent.trim().length === 0) {
    return createDefaultClassification('UNKNOWN', 0.1, 'no_text_content');
  }
  
  // Build input for ML model
  const input = {
    description: textContent,
    supplier: extractSupplier(textContent),
    documentContext: undefined,
    unit: extractUnit(textContent),
    documentType: undefined,
    geography: 'IN',
  };
  
  try {
    const result = await classifier.predict(input);
    
    // Map ML result to DocumentClassification
    const confidence = result.confidence;
    const documentType = result.documentType as DocumentType;
    
    // Determine extraction strategy based on document type
    const extractionStrategy = getExtractionStrategy(documentType);
    const extractionMethod = getExtractionMethod(documentType);
    
    // Calculate confidence band
    const confidenceBand = confidence >= 0.8 ? 'high' : confidence >= 0.5 ? 'medium' : 'low';
    
    // Build alternative predictions
    const alternatives = result.alternatives.map(alt => ({
      documentType: alt.documentType as DocumentType,
      confidence: alt.confidence,
    }));
    
    return {
      documentType,
      confidence,
      confidenceBand,
      extractionStrategy,
      extractionMethod,
      alternatives,
      ambiguityFlags: [],
      negativeEvidence: [],
      positiveEvidence: [],
      metadata: {
        classifierVersion: 'ml-v1.0.0',
        modelType: 'tfidf_logistic_regression',
        featuresUsed: ['description', 'supplier', 'unit', 'geography'],
      },
    };
  } catch (error) {
    console.error('[MLDocumentClassifier] Prediction failed:', error);
    return createDefaultClassification('UNKNOWN', 0.1, 'prediction_error');
  }
}

function createDefaultClassification(
  documentType: DocumentType,
  confidence: number,
  reason: string
): DocumentClassification {
  return {
    documentType,
    confidence,
    confidenceBand: 'low',
    extractionStrategy: ExtractionStrategy.TWO_PASS_AI,
    extractionMethod: ExtractionMethod.SEMANTIC_LLM,
    alternatives: [],
    ambiguityFlags: [reason],
    negativeEvidence: [],
    positiveEvidence: [],
    metadata: {
      classifierVersion: 'ml-v1.0.0-fallback',
      modelType: 'tfidf_logistic_regression',
      featuresUsed: [],
    },
  };
}

function extractSupplier(text: string): string | undefined {
  const lines = text.split('\n').slice(0, 10);
  for (const line of lines) {
    // Look for common supplier patterns
    if (/^(from|supplier|vendor|company|bill from|invoice from|by)\s*:?/i.test(line.trim())) {
      return line.replace(/^(from|supplier|vendor|company|bill from|invoice from|by)\s*:?\s*/i, '').trim().substring(0, 100);
    }
    if (/^(tneb|tangedco|msedcl|bescom|kseb|dgvcl|mgvcl|pgvcl|uppcl|hpseb|iocl|bpcl|hpcl|reliance|essar|shell|gail|igl|mgl)/i.test(line.trim())) {
      return line.trim().substring(0, 100);
    }
  }
  return undefined;
}

function extractUnit(text: string): string | undefined {
  const unitMatch = text.match(/\b(kWh|MWh|kWh|L|kL|KL|Ltr|Ltrs|kg|MT|tonne|SCM|Nm3|km|KVA|KW|MW)\b/i);
  return unitMatch ? unitMatch[1] : undefined;
}

function getExtractionStrategy(docType: DocumentType): ExtractionStrategy {
    switch (docType) {
      case 'ELECTRICITY_BILL':
      case 'FUEL_INVOICE':
      case 'FREIGHT_INVOICE':
      case 'WASTE_MANIFEST':
      case 'TRAVEL_DOCUMENT':
      case 'PURCHASE_INVOICE':
      case 'GST_INVOICE':
      case 'PRODUCTION_REPORT':
      case 'ERP_EXPORT':
      case 'BANK_STATEMENT':
      case 'MULTI_ACTIVITY_DOCUMENT':
        return 'TWO_PASS_AI' as ExtractionStrategy;
      default:
        return 'TWO_PASS_AI' as ExtractionStrategy;
    }
  }

function getExtractionMethod(docType: DocumentType): ExtractionMethod {
    return 'SEMANTIC_LLM' as ExtractionMethod;
  }

export { getMLClassifier };