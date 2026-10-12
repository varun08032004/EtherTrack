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
  DocumentClassification,
} from './types';
import { classifyDocumentML } from './mlDocumentClassifier';
import { extractCarbonActivities } from './carbonSemanticExtractor';
import { reconstructActivities } from './activityReconstructionEngine';
import { calculateConfidence, getConfidenceBand } from './confidenceEngine';
import { classifyActivitiesAdvisory } from './activityClassifier';
import { detectAnomalies } from './anomalyDetector';
import { detectDuplicates } from './duplicateDetector';
import { validateExtractionOutput } from './security';
import { aiModelGateway } from '../../ai/modelGateway.mts';
import { scanInput } from '../../ai/modelSecurity';
import { TwoPassExtractor, createTwoPassExtractor, TwoPassExtractionResult } from './twoPassExtractor';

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
  private twoPassExtractor: TwoPassExtractor;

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
    this.twoPassExtractor = createTwoPassExtractor({
      enablePass1Discovery: true,
      enablePass2Extraction: true,
      enableValidation: true,
      enableRetry: true,
      maxRetries: 1,
      retryOnIncomplete: true,
    });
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
      // Stage 1: Document Classification (ML-based)
      const classificationStage = await this.runStage('classification', async () => {
        return classifyDocumentML(textContent, mimeType, {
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

      // Determine extraction strategy (provided by ML classifier)
      const extractionStrategy = classification.extractionStrategy;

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

      // NEW: Two-Pass AI Extraction (replaces semantic + LLM + reconstruction)
      let twoPassResult: TwoPassExtractionResult;
      if (this.options.enableSemanticExtraction && this.options.enableReconstruction && extractionStrategy !== 'STRUCTURED_FILE') {
        const twoPassStage = await this.runStage('two_pass_extraction', async () => {
          return await this.twoPassExtractor.extract(textContent, classification, context);
        });
        stages.push(twoPassStage);

        if (!twoPassStage.success || !twoPassStage.output) {
          throw new Error('Two-pass extraction failed');
        }

        twoPassResult = twoPassStage.output as TwoPassExtractionResult;
      } else {
        // Fallback for structured files: use existing pipeline
        const fallbackStage = await this.runStage('fallback_extraction', async () => {
          const semanticOutput = await extractCarbonActivities(
            extractedData.rawText,
            extractedData.tables,
            classification,
            context
          );
          return { activities: semanticOutput.activities };
        });
        stages.push(fallbackStage);

        if (!fallbackStage.success || !fallbackStage.output) {
          throw new Error('Fallback extraction failed');
        }

        // Wrap fallback result in two-pass format
        twoPassResult = {
          pass1: { activities: [], documentStructure: { totalPages: 1, hasTables: false, sections: [] }, warnings: [] },
          pass2: [],
          validation: { isComplete: true, missingCandidates: [], orphanedExtractions: [], duplicates: [], contradictions: [], fieldCoverage: {}, criticalFieldsMissing: [], recommendation: 'ACCEPT' },
          evidenceValidation: { isValid: true, fieldValidations: [], unsupportedFields: [] },
          contradictions: [],
          finalActivities: fallbackStage.output.activities,
          metadata: { totalLatencyMs: 0, pass1LatencyMs: 0, pass2LatencyMs: 0, totalTokens: 0, pass1Tokens: 0, pass2Tokens: 0, retryCount: 0, timestamp: new Date().toISOString() }
        };
      }

      let reconstructedActivities = twoPassResult.finalActivities;

      // Stage 3: Activity Classification (ADVISORY ONLY - does not override model extraction)
      let classifierPredictions: Array<{ activityId: string; predictedType: string; confidence: number; agreement: boolean }> = [];
      if (this.options.enableClassification && reconstructedActivities.length > 0) {
        const classificationStage = await this.runStage('activity_classification', async () => {
          return classifyActivitiesAdvisory(reconstructedActivities, context);
        });
        stages.push(classificationStage);

        if (classificationStage.success && classificationStage.output) {
          // Store classifier predictions for comparison/review, but DO NOT overwrite model extraction
          classifierPredictions = classificationStage.output as Array<{ activityId: string; predictedType: string; confidence: number; agreement: boolean }>;
          
          // Add classifier predictions to activity metadata for review routing
          for (const activity of reconstructedActivities) {
            const classifierPred = classifierPredictions.find(p => p.activityId === activity.activityId);
            if (classifierPred) {
              activity.classification = {
                ...activity.classification,
                classifierPrediction: classifierPred.predictedType,
                classifierConfidence: classifierPred.confidence,
                classifierAgreement: classifierPred.agreement,
                classifierDisagreement: !classifierPred.agreement ? {
                  modelPrediction: activity.classification.activityType,
                  classifierPrediction: classifierPred.predictedType,
                  reason: 'Classifier disagrees with model extraction',
                } : undefined,
              };
            }
          }
        }
      }

      // Stage 4: Confidence Calculation
      const confidenceStage = await this.runStage('confidence_calculation', async () => {
        return this.calculateOverallConfidence(reconstructedActivities, classification);
      });
      stages.push(confidenceStage);

      let overallConfidence = confidenceStage.output as {
        overall: number;
        confidenceBand: 'AUTO_APPROVE' | 'HIGH_CONFIDENCE' | 'REVIEW_RECOMMENDED' | 'MANUAL_REVIEW_REQUIRED' | 'REJECT';
        criticalFieldWeights: Record<string, number>;
      } || { overall: 0.5, confidenceBand: 'REVIEW_RECOMMENDED', criticalFieldWeights: {} };

      // Stage 5: Anomaly Detection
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

      // Stage 6: Duplicate Detection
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

      // Add two-pass validation warnings to anomalies
      if (twoPassResult.validation && twoPassResult.validation.recommendation !== 'ACCEPT') {
        anomalies.push({
          code: 'TWO_PASS_VALIDATION',
          message: `Two-pass validation: ${twoPassResult.validation.recommendation} - ${twoPassResult.validation.missingCandidates.length} missing, ${twoPassResult.validation.orphanedExtractions.length} orphaned, ${twoPassResult.validation.contradictions.length} contradictions`,
          severity: twoPassResult.validation.recommendation === 'HUMAN_REVIEW' ? 'ERROR' : 'WARNING'
        });
      }

      if (twoPassResult.evidenceValidation && !twoPassResult.evidenceValidation.isValid) {
        anomalies.push({
          code: 'EVIDENCE_GROUNDING',
          message: `${twoPassResult.evidenceValidation.unsupportedFields.length} fields lack evidence grounding`,
          severity: 'WARNING'
        });
      }

      if (twoPassResult.contradictions && twoPassResult.contradictions.length > 0) {
        anomalies.push({
          code: 'CONTRADICTION_DETECTED',
          message: `${twoPassResult.contradictions.length} contradictions detected`,
          severity: 'ERROR'
        });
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

  private async extractWithLLM(
    textContent: string,
    classification: DocumentClassification,
    context: AIExtractionContext
  ): Promise<{ activities: AIExtractedActivity[] }> {
    // Security scan input
    const securityScan = scanInput({
      messages: [
        { role: 'system', content: 'Extract carbon activity data.' },
        { role: 'user', content: textContent }
      ],
      metadata: {}
    });

    if (!securityScan.safe) {
      throw new Error(`Security scan failed: ${securityScan.threats.map(t => t.type).join(', ')}`);
    }

    // Use the production prompt from registry
    const promptVersion = aiModelGateway.getActivePromptVersion('carbon-document-extraction');
    
    let result: { parsed?: unknown };
    
    if (promptVersion) {
      // Use versioned prompt
      result = await aiModelGateway.generateWithPrompt(
        'carbon-document-extraction',
        promptVersion.version,
        {
          documentText: textContent,
          documentTypeHint: classification.documentType,
          mimeType: 'text/plain',
          fileName: 'document.txt',
        },
        {
          responseFormat: { type: 'json_object' },
          temperature: 0.1,
          maxTokens: 4096,
          routingDecision: 'llm',
          organizationId: context.organizationId,
          userId: context.userId,
        }
      );
    } else {
      // Fallback to inline prompt
      const systemPrompt = `You are EtherTrack's Carbon Intelligence AI. Extract structured carbon activity data from enterprise documents.

CRITICAL RULES:
1. NEVER calculate or output authoritative CO2e values.
2. NEVER invent emission factors, factor versions, methodology versions, or calculation hashes.
3. ONLY extract information explicitly present in the source document with clear evidence.
4. If a field cannot be grounded in source evidence, set value to null and confidence to low.
5. Return ONLY valid JSON matching the specified schema.

Output schema:
{
  "documentClassification": {
    "documentType": "ELECTRICITY_BILL|FUEL_INVOICE|PURCHASE_INVOICE|FREIGHT_INVOICE|WASTE_MANIFEST|TRAVEL_DOCUMENT|PRODUCTION_REPORT|ERP_EXPORT|BANK_STATEMENT|UNKNOWN|MULTI_ACTIVITY_DOCUMENT",
    "confidence": 0.0-1.0,
    "alternativeTypes": [{"documentType": "...", "confidence": 0.0-1.0}],
    "reasoning": ["evidence-based reasons"],
    "detectedSignals": ["keywords/patterns found"],
    "extractionStrategy": "TEXT|TABLE|OCR|MULTIMODAL|HYBRID|STRUCTURED_FILE"
  },
  "activities": [
    {
      "activityId": "unique-id",
      "reconstructedActivity": {
        "fields": {
          "activityType": {"value": "GRID_ELECTRICITY|DIESEL_COMBUSTION|...", "confidence": 0.0-1.0, "source": {"rawText": "...", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "quantity": {"value": 14820, "confidence": 0.0-1.0, "source": {"rawText": "14,820 kWh", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "unit": {"value": "kWh", "confidence": 0.0-1.0, "source": {"rawText": "kWh", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "activityDate": {"value": "2024-08-15", "confidence": 0.0-1.0, "source": {"rawText": "15/08/2024", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "geography": {"value": "IN", "confidence": 0.0-1.0, "source": {"rawText": "Mumbai, Maharashtra", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "region": {"value": "Maharashtra", "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "city": {"value": "Mumbai", "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "scope": {"value": 2, "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "category": {"value": "Purchased Electricity", "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "supplier": {"value": "MSEDCL", "confidence": 0.0-1.0, "source": {"rawText": "MSEDCL", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "reportedCo2e": {"value": "12.5", "confidence": 0.0-1.0, "source": {"rawText": "12.5 tCO2e", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false}
        },
        "completenessScore": 0.0-1.0,
        "missingRequiredFields": [],
        "derivations": [],
        "readyForCalculation": true
      },
      "documentProvenance": {
        "documentId": "doc-123",
        "page": 1,
        "sheet": "Sheet1",
        "row": 5,
        "lineItemIndex": 0,
        "rawTextSnippet": "relevant excerpt from document"
      },
      "confidence": {
        "documentClassification": 0.9,
        "textExtraction": 0.85,
        "quantityExtraction": 0.95,
        "unitDetection": 0.95,
        "activityClassification": 0.9,
        "temporalResolution": 0.8,
        "geographyResolution": 0.85,
        "hierarchyResolution": 0.7,
        "overall": 0.87,
        "confidenceBand": "HIGH_CONFIDENCE",
        "criticalFieldWeights": {}
      },
      "classification": {
        "activityType": "GRID_ELECTRICITY",
        "scope": 2,
        "category": "Purchased Electricity",
        "confidence": 0.9,
        "alternatives": []
      },
      "anomalies": [],
      "sourceClaims": {
        "reportedCo2e": {"value": "12.5", "unit": "tCO2e", "rawText": "12.5 tCO2e"},
        "reportedFactor": {"value": "0.82", "unit": "kgCO2e/kWh", "rawText": "Emission factor: 0.82 kgCO2e/kWh"},
        "reportedMethodology": "GHG Protocol",
        "rawText": "original document text containing claims"
      }
    }
  ],
  "confidence": {
    "documentClassification": 0.9,
    "textExtraction": 0.85,
    "quantityExtraction": 0.95,
    "unitDetection": 0.95,
    "activityClassification": 0.9,
    "temporalResolution": 0.8,
    "geographyResolution": 0.85,
    "hierarchyResolution": 0.7,
    "overall": 0.87,
    "confidenceBand": "HIGH_CONFIDENCE",
    "criticalFieldWeights": {}
  },
  "warnings": [],
  "unresolvedAmbiguities": [],
  "documentMetadata": {
    "documentId": "doc-123",
    "fileName": "electricity_bill_aug2024.pdf",
    "mimeType": "application/pdf",
    "fileSize": 102400,
    "documentHash": "sha256..."
  }
}`;

      result = await aiModelGateway.generate(
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Extract carbon activity data from this document:\n\n${textContent}` }
        ],
        {
          responseFormat: { type: 'json_object' },
          temperature: 0.1,
          maxTokens: 4096,
          routingDecision: 'llm',
          organizationId: context.organizationId,
          userId: context.userId,
        }
      );
    }

    if (!result.parsed) {
      throw new Error('LLM returned invalid JSON');
    }

    const output = result.parsed as any;
    return { activities: output.activities || [] };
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