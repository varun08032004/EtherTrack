import {
  DocumentType,
  ExtractionStrategy,
  ExtractionMethod,
  DocumentClassificationResult,
  CarbonAIExtractionOutput,
  AIExtractionContext,
  AIDocumentJob,
  AIExtractedActivity,
  ParsedActivityCandidate,
} from './types';
import { classifyDocument, getDefaultExtractionStrategy } from './documentClassifier';
import { extractCarbonActivities } from './carbonSemanticExtractor';
import { reconstructActivities } from './activityReconstructionEngine';
import { calculateConfidence, getConfidenceBand } from './confidenceEngine';
import { classifyActivities } from './activityClassifier';
import { detectAnomalies } from './anomalyDetector';
import { detectDuplicates } from './duplicateDetector';
import { validateExtractionOutput } from './security';

export interface ExtractionPipelineOptions {
  enableOCR?: boolean;
  enableTableExtraction?: boolean;
  enableSemanticExtraction?: boolean;
  enableReconstruction?: boolean;
  enableClassification?: boolean;
  enableAnomalyDetection?: boolean;
  enableDuplicateDetection?: boolean;
  maxRetries?: number;
  timeoutMs?: number;
}

export interface PipelineStageResult {
  stage: string;
  success: boolean;
  durationMs: number;
  output?: unknown;
  error?: string;
  warnings: string[];
}

export class AIExtractionOrchestrator {
  private options: Required<ExtractionPipelineOptions>;

  constructor(options: ExtractionPipelineOptions = {}) {
    this.options = {
      enableOCR: options.enableOCR ?? true,
      enableTableExtraction: options.enableTableExtraction ?? true,
      enableSemanticExtraction: options.enableSemanticExtraction ?? true,
      enableReconstruction: options.enableReconstruction ?? true,
      enableClassification: options.enableClassification ?? true,
      enableAnomalyDetection: options.enableAnomalyDetection ?? true,
      enableDuplicateDetection: options.enableDuplicateDetection ?? true,
      maxRetries: options.maxRetries ?? 2,
      timeoutMs: options.timeoutMs ?? 300000,
    };
  }

  async processDocument(
    job: AIDocumentJob,
    textContent: string,
    mimeType: string,
    context: AIExtractionContext
  ): Promise<CarbonAIExtractionOutput> {
    const stages: PipelineStageResult[] = [];
    const startTime = Date.now();

    try {
      // Stage 1: Document Classification
      const classificationStage = await this.runStage('classification', async () => {
        return classifyDocument(textContent, mimeType, {
          hasText: textContent.length > 0,
          fileName: job.fileName,
        });
      });
      stages.push(classificationStage);

      if (!classificationStage.success || !classificationStage.output) {
        throw new Error('Document classification failed');
      }

      const classification = classificationStage.output as DocumentClassification;
      job.documentClassification = classification;

      // Determine extraction strategy
      const extractionStrategy = classification.extractionStrategy ||
        getDefaultExtractionStrategy(classification.documentType, mimeType);

      // Stage 2: Content Extraction (based on strategy)
      const extractionStage = await this.runStage('extraction', async () => {
        return await this.extractContent(
          textContent,
          mimeType,
          extractionStrategy,
          job,
          context
        );
      });
      stages.push(extractionStage);

      if (!extractionStage.success) {
        throw new Error('Content extraction failed');
      }

      const extractedData = extractionStage.output as { activities: AIExtractedActivity[]; rawText: string; tables: unknown[] };

      // Stage 3: Semantic Extraction
      let semanticOutput: { activities: AIExtractedActivity[] } = { activities: [] };
      if (this.options.enableSemanticExtraction && this.options.enableReconstruction) {
        const semanticStage = await this.runStage('semantic_extraction', async () => {
          return await extractCarbonActivities(
            extractedData.rawText,
            extractedData.tables,
            classification,
            context
          );
        });
        stages.push(semanticStage);

        if (semanticStage.success && semanticStage.output) {
          semanticOutput = semanticStage.output as { activities: AIExtractedActivity[] };
        }
      }

      // Stage 4: Activity Reconstruction
      let reconstructedActivities: AIExtractedActivity[] = [];
      if (this.options.enableReconstruction) {
        const reconstructionStage = await this.runStage('reconstruction', async () => {
          const baseActivities = semanticOutput.activities.length > 0
            ? semanticOutput.activities
            : extractedData.activities;

          return await reconstructActivities(baseActivities, context);
        });
        stages.push(reconstructionStage);

        if (reconstructionStage.success && reconstructionStage.output) {
          reconstructedActivities = reconstructionStage.output as AIExtractedActivity[];
        } else {
          reconstructedActivities = semanticOutput.activities.length > 0
            ? semanticOutput.activities
            : extractedData.activities;
        }
      } else {
        reconstructedActivities = semanticOutput.activities.length > 0
          ? semanticOutput.activities
          : extractedData.activities;
      }

      // Stage 5: Activity Classification
      if (this.options.enableClassification && reconstructedActivities.length > 0) {
        const classificationStage = await this.runStage('activity_classification', async () => {
          return classifyActivities(reconstructedActivities, context);
        });
        stages.push(classificationStage);

        if (classificationStage.success && classificationStage.output) {
          reconstructedActivities = classificationStage.output as AIExtractedActivity[];
        }
      }

      // Stage 6: Confidence Calculation
      const confidenceStage = await this.runStage('confidence_calculation', async () => {
        return this.calculateOverallConfidence(reconstructedActivities, classification);
      });
      stages.push(confidenceStage);

      let overallConfidence = confidenceStage.output as {
        overall: number;
        confidenceBand: 'AUTO_APPROVE' | 'HIGH_CONFIDENCE' | 'REVIEW_RECOMMENDED' | 'MANUAL_REVIEW_REQUIRED' | 'REJECT';
        criticalFieldWeights: Record<string, number>;
      } || { overall: 0.5, confidenceBand: 'REVIEW_RECOMMENDED', criticalFieldWeights: {} };

      // Stage 7: Anomaly Detection
      let anomalies: import('./types').AIExtractionWarning[] = [];
      if (this.options.enableAnomalyDetection && reconstructedActivities.length > 0) {
        const anomalyStage = await this.runStage('anomaly_detection', async () => {
          return detectAnomalies(reconstructedActivities, context);
        });
        stages.push(anomalyStage);

        if (anomalyStage.success && anomalyStage.output) {
          anomalies = anomalyStage.output as import('./types').AIExtractionWarning[];
        }
      }

      // Stage 8: Duplicate Detection
      let duplicateResult: import('./types').DuplicateDetectionResult | null = null;
      if (this.options.enableDuplicateDetection && reconstructedActivities.length > 0) {
        const duplicateStage = await this.runStage('duplicate_detection', async () => {
          return detectDuplicates(reconstructedActivities, context);
        });
        stages.push(duplicateStage);

        if (duplicateStage.success && duplicateStage.output) {
          duplicateResult = duplicateStage.output as import('./types').DuplicateDetectionResult;
        }
      }

      // Build final output
      const output: CarbonAIExtractionOutput = {
        documentClassification: classification,
        activities: reconstructedActivities,
        confidence: {
          documentClassification: classification.confidence,
          textExtraction: 0.8,
          quantityExtraction: overallConfidence.criticalFieldWeights.quantity || 0.5,
          unitDetection: overallConfidence.criticalFieldWeights.unit || 0.5,
          activityClassification: overallConfidence.criticalFieldWeights.activityClassification || 0.5,
          temporalResolution: overallConfidence.criticalFieldWeights.temporalResolution || 0.5,
          geographyResolution: overallConfidence.criticalFieldWeights.geographyResolution || 0.5,
          hierarchyResolution: overallConfidence.criticalFieldWeights.hierarchyResolution || 0.5,
          overall: overallConfidence.overall,
          confidenceBand: overallConfidence.confidenceBand,
          criticalFieldWeights: overallConfidence.criticalFieldWeights,
        },
        warnings: anomalies,
        unresolvedAmbiguities: this.collectAmbiguities(reconstructedActivities),
        documentMetadata: {
          documentId: job.documentId,
          fileName: job.fileName,
          mimeType,
          fileSize: job.fileSize,
          documentHash: this.computeHash(textContent),
        },
      };

      // Validate output schema
      const validationStage = await this.runStage('output_validation', async () => {
        return validateExtractionOutput(output);
      });
      stages.push(validationStage);

      if (!validationStage.success) {
        throw new Error(`Output validation failed: ${validationStage.error}`);
      }

      job.extractionOutput = output;
      job.status = 'COMPLETED';
      job.completedAt = new Date().toISOString();

      return output;

    } catch (error) {
      job.status = 'FAILED';
      job.error = error instanceof Error ? error.message : 'Unknown error';
      job.completedAt = new Date().toISOString();
      throw error;
    }
  }

  private async runStage(stageName: string, fn: () => Promise<unknown>): Promise<PipelineStageResult> {
    const startTime = Date.now();
    try {
      const output = await fn();
      return {
        stage: stageName,
        success: true,
        durationMs: Date.now() - startTime,
        output,
        warnings: [],
      };
    } catch (error) {
      return {
        stage: stageName,
        success: false,
        durationMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
        warnings: [],
      };
    }
  }

  private async extractContent(
    textContent: string,
    mimeType: string,
    strategy: ExtractionStrategy,
    job: AIDocumentJob,
    context: AIExtractionContext
  ): Promise<{ activities: AIExtractedActivity[]; rawText: string; tables: unknown[] }> {
    // For structured files, use the existing file ingestion pipeline
    if (strategy === 'STRUCTURED_FILE') {
      return this.extractFromStructuredFile(textContent, mimeType, context);
    }

    // For text-based extraction
    if (strategy === 'TEXT' || strategy === 'HYBRID') {
      return this.extractFromText(textContent, context);
    }

    // For OCR-based extraction
    if (strategy === 'OCR' || strategy === 'MULTIMODAL') {
      return this.extractFromOCR(job, context);
    }

    // Fallback
    return { activities: [], rawText: textContent, tables: [] };
  }

  private async extractFromStructuredFile(
    textContent: string,
    mimeType: string,
    context: AIExtractionContext
  ): Promise<{ activities: AIExtractedActivity[]; rawText: string; tables: unknown[] }> {
    // This would integrate with the existing file ingestion modules
    // For now, return a placeholder that will be processed by the existing CSV/Excel parsers
    return {
      activities: [],
      rawText: textContent,
      tables: [],
    };
  }

  private async extractFromText(
    textContent: string,
    context: AIExtractionContext
  ): Promise<{ activities: AIExtractedActivity[]; rawText: string; tables: unknown[] }> {
    // Use natural language parsing for text content
    const { parseNaturalLanguage } = await import('./naturalLanguageParser');
    const nlResult = await parseNaturalLanguage(textContent, context);

    const activities: AIExtractedActivity[] = nlResult.activities.map((a, idx) => ({
      activityId: `nl-${idx}-${Date.now()}`,
      reconstructedActivity: {
        fields: {
          activityType: {
            value: a.activityType,
            confidence: a.confidence,
            source: { rawText: textContent, extractionMethod: 'AI' },
            extractionMethod: 'AI',
            normalized: false,
          },
          quantity: a.quantity ? {
            value: a.quantity,
            confidence: a.confidence,
            source: { rawText: textContent, extractionMethod: 'AI' },
            extractionMethod: 'AI',
            normalized: false,
          } : undefined,
          unit: a.unit ? {
            value: a.unit,
            confidence: a.confidence,
            source: { rawText: textContent, extractionMethod: 'AI' },
            extractionMethod: 'AI',
            normalized: false,
          } : undefined,
          activityDate: a.period ? {
            value: a.period.start,
            confidence: a.confidence,
            source: { rawText: textContent, extractionMethod: 'AI' },
            extractionMethod: 'AI',
            normalized: false,
          } : undefined,
          geography: a.geography ? {
            value: a.geography,
            confidence: a.confidence,
            source: { rawText: textContent, extractionMethod: 'AI' },
            extractionMethod: 'AI',
            normalized: false,
          } : undefined,
        },
        completenessScore: a.confidence,
        missingRequiredFields: [],
        derivations: [],
        readyForCalculation: !!a.quantity && !!a.unit && !!a.activityType,
      },
      documentProvenance: {
        documentId: '',
        rawTextSnippet: textContent.substring(0, 500),
      },
      confidence: {
        documentClassification: 0.7,
        textExtraction: a.confidence,
        quantityExtraction: a.quantity ? a.confidence : 0,
        unitDetection: a.unit ? a.confidence : 0,
        activityClassification: a.confidence,
        temporalResolution: a.period ? a.confidence : 0,
        geographyResolution: a.geography ? a.confidence : 0,
        hierarchyResolution: 0,
        overall: a.confidence,
        confidenceBand: getConfidenceBand(a.confidence),
        criticalFieldWeights: {},
      },
      classification: {
        activityType: a.activityType,
        scope: a.scope || 1,
        category: '',
        confidence: a.confidence,
        alternatives: [],
      },
      anomalies: [],
    }));

    return { activities, rawText: textContent, tables: [] };
  }

  private async extractFromOCR(
    job: AIDocumentJob,
    context: AIExtractionContext
  ): Promise<{ activities: AIExtractedActivity[]; rawText: string; tables: unknown[] }> {
    // Placeholder for OCR integration
    // Would integrate with Tesseract, AWS Textract, Google Vision, Azure Form Recognizer, etc.
    return {
      activities: [],
      rawText: '',
      tables: [],
    };
  }

  private calculateOverallConfidence(
    activities: AIExtractedActivity[],
    classification: DocumentClassification
  ): {
    overall: number;
    confidenceBand: 'AUTO_APPROVE' | 'HIGH_CONFIDENCE' | 'REVIEW_RECOMMENDED' | 'MANUAL_REVIEW_REQUIRED' | 'REJECT';
    criticalFieldWeights: Record<string, number>;
  } {
    if (activities.length === 0) {
      return {
        overall: 0.1,
        confidenceBand: 'REJECT',
        criticalFieldWeights: {},
      };
    }

    // Weight critical fields higher
    const weights = {
      quantityExtraction: 0.30,
      unitDetection: 0.25,
      activityClassification: 0.20,
      temporalResolution: 0.10,
      geographyResolution: 0.05,
      hierarchyResolution: 0.05,
      textExtraction: 0.03,
      documentClassification: 0.02,
    };

    let weightedSum = 0;
    let totalWeight = 0;
    const criticalFieldWeights: Record<string, number> = {};

    for (const [field, weight] of Object.entries(weights)) {
      const avgConfidence = activities.reduce((sum, a) => sum + (a.confidence[field as keyof typeof a.confidence] || 0), 0) / activities.length;
      weightedSum += avgConfidence * weight;
      totalWeight += weight;
      criticalFieldWeights[field] = Math.round(avgConfidence * 100) / 100;
    }

    const overall = totalWeight > 0 ? weightedSum / totalWeight : 0.5;
    const confidenceBand = getConfidenceBand(overall);

    return { overall: Math.round(overall * 100) / 100, confidenceBand, criticalFieldWeights };
  }

  private collectAmbiguities(activities: AIExtractedActivity[]): import('./types').UnresolvedAmbiguity[] {
    const ambiguities: import('./types').UnresolvedAmbiguity[] = [];

    for (const activity of activities) {
      if (activity.classification.alternatives.length > 0) {
        const topAlt = activity.classification.alternatives[0];
        if (activity.classification.confidence - topAlt.confidence < 0.15) {
          ambiguities.push({
            field: 'activityType',
            possibleValues: [
              { value: activity.classification.activityType, confidence: activity.classification.confidence },
              { value: topAlt.activityType, confidence: topAlt.confidence },
            ],
            reason: 'Multiple activity types with similar confidence',
          });
        }
      }

      for (const [fieldName, field] of Object.entries(activity.reconstructedActivity.fields)) {
        if (field && field.confidence < 0.6) {
          ambiguities.push({
            field: fieldName,
            possibleValues: [{ value: field.value, confidence: field.confidence }],
            reason: `Low confidence in ${fieldName} extraction`,
          });
        }
      }
    }

    return ambiguities;
  }

  private computeHash(text: string): string {
    // Simple hash for document fingerprinting
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).substring(0, 16);
  }

  async processBatch(
    jobs: AIDocumentJob[],
    context: AIExtractionContext
  ): Promise<CarbonAIExtractionOutput[]> {
    const results: CarbonAIExtractionOutput[] = [];

    for (const job of jobs) {
      try {
        const result = await this.processDocument(job, '', '', context);
        results.push(result);
      } catch (error) {
        console.error(`Failed to process document ${job.documentId}:`, error);
        results.push({
          documentClassification: { documentType: 'UNKNOWN', confidence: 0, alternativeTypes: [], reasoning: ['Processing failed'], detectedSignals: [], extractionStrategy: 'TEXT' },
          activities: [],
          confidence: { documentClassification: 0, textExtraction: 0, quantityExtraction: 0, unitDetection: 0, activityClassification: 0, temporalResolution: 0, geographyResolution: 0, hierarchyResolution: 0, overall: 0, confidenceBand: 'REJECT', criticalFieldWeights: {} },
          warnings: [{ code: 'PROCESSING_FAILED', message: error instanceof Error ? error.message : 'Unknown error', severity: 'ERROR' }],
          unresolvedAmbiguities: [],
          documentMetadata: { documentId: job.documentId, fileName: job.fileName, mimeType: job.mimeType, fileSize: job.fileSize, documentHash: '' },
        });
      }
    }

    return results;
  }
}

export function createOrchestrator(options?: ExtractionPipelineOptions): AIExtractionOrchestrator {
  return new AIExtractionOrchestrator(options);
}