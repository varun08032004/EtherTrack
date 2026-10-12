# AI Document Classifier - Current State Audit

## Current Architecture

### Document Classification Pipeline
```
IngestionEngine → Document Classification → Two-Pass AI Extraction → Evidence Validation → Activity Normalization → Facility Resolution → Factor Resolution → CalculationEngine → emission_calculations
```

### Current Implementation

#### Heuristic Classifier (`documentClassifier.ts`)
- **Location**: `src/services/ingestion/ai/documentClassifier.ts`
- **Method**: Keyword/pattern matching with negative evidence
- **Document Types**: 13 types (ELECTRICITY_BILL, FUEL_INVOICE, FREIGHT_INVOICE, TRAVEL_DOCUMENT, WASTE_MANIFEST, PURCHASE_INVOICE, REFRIGERANT_DOCUMENT, GST_INVOICE, TRANSPORT_DOCUMENT, WEIGHBRIDGE_SLIP, UTILITY_BILL, PURCHASE_ORDER, DELIVERY_CHALLAN, ERP_EXPORT, ACCOUNTING_EXPORT, GENERAL_SPREADSHEET, GENERAL_DOCUMENT, UNKNOWN)
- **Scoring**: Keyword/pattern matching with weights, negative evidence subtraction
- **Output**: DocumentClassification with confidence, alternativeTypes, reasoning

#### Learned Classifier (`DocumentClassifierML`)
- **Location**: `src/services/ml/documentClassifierML.ts`
- **Method**: TF-IDF (word + char n-grams) + Logistic Regression (one-vs-rest)
- **Features**: Word/char n-grams (1-2), TF-IDF weighting, L2 normalization
- **Classes**: 12 document types
- **Training**: Logistic Regression with L2 regularization (C parameter)
- **Status**: Implemented but NOT integrated into production pipeline
- **Artifacts**: JSON serialization with weights, intercept, vocabulary, IDF

#### Training Pipeline
- **Location**: `src/services/ml/training/trainer.ts`, `train-document-classifier.ts`
- **Algorithm**: TF-IDF + Logistic Regression (one-vs-rest)
- **Optimization**: Gradient descent with L2 regularization (C parameter)
- **Validation**: Macro F1 on validation set
- **Artifacts**: JSON serialization with weights, intercept, vocabulary, IDF

#### Benchmark Infrastructure
- **Benchmark Runner**: `src/services/ai/benchmark/runner/benchmark-runner.ts`
- **Two-Pass Extractor**: `src/services/ingestion/ai/twoPassExtractor.ts`
- **Gold Dataset v3**: 274 examples (22 real + 252 synthetic), 9 categories, 70/15/15 split
- **Test Split**: 56 examples (from 56 test + holdout)

### Current Performance (5.7L Baseline)
| Metric | Value | Target |
|--------|-------|--------|
| Document Classification | 46.4% | ≥95% |
| Activity F1 | 57.7% | ≥95% |
| Activity Precision | 76.7% | ≥95% |
| Activity Recall | 53.6% | ≥95% |
| Factor Top-1 | 100% | ≥95% |
| Security | 100% | 100% |
| Tests | 721/728 | - |

### Key Blocker: Heuristic Classifier Limitations
The heuristic classifier in `documentClassifier.ts` has fundamental limitations:
1. **No context awareness** - Keyword matching without document context
2. **Positive evidence only (initially)** - Negative evidence added but penalties too weak
3. **No semantic understanding** - Can't distinguish "purchase invoice for refrigerant" vs "refrigerant service record"
4. **ELECTRICITY_BILL bias** - Generic terms ("bill", "invoice", "consumption") match almost all documents

### Database / Migrations
- **Applied**: 54 migrations (001-054)
- **Latest**: 054_update_activity_categories_factors.sql
- **Pending**: None
- **Database**: Supabase/PostgreSQL (configured via .env)

### Files Modified in 5.7M
- `documentClassifier.ts` - Added negative evidence, rebalanced weights, added TRAVEL_DOCUMENT, REFRIGERANT_DOCUMENT, WASTE_MANIFEST, PURCHASE_INVOICE patterns
- `extractionOrchestrator.ts` - Removed destructive `classifyActivities()` override, made advisory
- `activityClassifier.ts` - Added `classifyActivitiesAdvisory()` function
- `twoPassExtractor.ts` - Modularized into 6 files
- `prompts.ts`, `pass2Prompt.ts` - Externalized prompts
- `benchmarks` - Added ML training script, benchmark runner

### Integration Points
| Component | Current Integration |
|-----------|---------------------|
| `extractionOrchestrator.ts` | Uses `TwoPassExtractor` → `classifyActivitiesAdvisory()` (advisory only) |
| `twoPassExtractor.ts` | Uses `classifyDocument()` for doc classification |
| `benchmark-runner.ts` | Uses `TwoPassExtractor` + `classifyDocument()` |
| `train-document-classifier.ts` | Trains `DocumentClassifierML` on Gold v3 |

### ML Classifier Current State
The `DocumentClassifierML` exists but:
1. Uses default vocabulary (untrained)
2. Not integrated into production pipeline
3. No trained model artifact exists
4. Not benchmarked against Gold v3 test split

### Next Steps Required (per 5.7N)
1. Train `DocumentClassifierML` on Gold v3 with proper splits
2. Integrate into `TwoPassExtractor` / `extractionOrchestrator`
3. Run full benchmark with ML classifier
4. Implement confidence calibration
5. Run full 274-example benchmark
6. Run 100-document E2E validation