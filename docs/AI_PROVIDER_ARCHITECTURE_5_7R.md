# AI Provider Architecture — Milestone 5.7R

## Overview

This document describes the AI provider architecture for EtherTrack's carbon intelligence pipeline, including primary/secondary provider routing, failover policies, circuit breaking, and telemetry.

---

## Current State (5.7R)

### Primary Provider
- **Provider**: NVIDIA Nemotron 3 Ultra
- **Endpoint**: `https://integrate.api.nvidia.com/v1`
- **Model**: `nvidia/nemotron-3-ultra-550b-a55b`
- **Type**: `nvidia`
- **Priority**: 10 (highest)
- **Status**: Configured but unreliable (~55% HTTP 503, ~3% HTTP 429, ~3% ECONNRESET)

### Secondary Provider
- **Provider**: OpenAI-compatible (not configured)
- **Type**: `openai`
- **Priority**: 5
- **Status**: `SECONDARY_PROVIDER_NOT_CONFIGURED` - No credentials in `.env`

### Provider Registry
- `ModelRegistry` manages provider registration, health, and selection
- Priority-based selection (higher = preferred)
- Health checks every 60s
- Basic fallback in `ModelRegistry.chat()`

### Request Flow

```
Request (generate)
    ↓
AIModelGateway.generate()
    ↓
ModelRegistry.chat()
    ├── Try Primary (NVIDIA)
    │   ├── Success → return
    │   └── Failure (retryable provider error)
    │       ↓
    │   Bounded retries (max 3, exponential backoff + jitter)
    │       ↓
    │   Still failing?
    │       ↓
    │   Circuit Breaker OPEN → Route to Secondary
    │       ↓
    │   Secondary Provider (OpenAI-compatible)
    │       ↓
    │   Success/Failure → Continue with result
    │       ↓
    │   Final Failure → REVIEW/FAILED
    ↓
Response + Telemetry
```

---

## Target Architecture (Post-5.7R)

### Provider Abstraction

```typescript
interface AIModelProvider {
  providerId: AIProvider;
  modelId: string;
  
  classifyDocument(input: ClassificationInput): Promise<ClassificationResult>;
  extractActivities(input: ExtractionInput): Promise<ExtractionResult>;
  healthCheck(): Promise<ProviderHealth>;
  getCapabilities(): ProviderCapabilities;
}
```

### Routing Policy

```
Document
    ↓
Primary Provider (NVIDIA)
    ↓
SUCCESS → Continue pipeline
    ↓
FAILURE (503/ECONNRESET/timeout)
    ↓
Bounded Retry (max 3, exponential backoff + jitter)
    ↓
STILL UNAVAILABLE
    ↓
Circuit Breaker OPEN → Route to Secondary
    ↓
Secondary Provider (OpenAI-compatible)
    ↓
SUCCESS/FAILURE → Continue with result
```

### Failover Conditions (ONLY for transient provider failures)
- HTTP 503 Service Unavailable
- HTTP 429 Rate Limited
- HTTP 500/502/504 transient server errors
- ECONNRESET / network timeout
- Request timeout

### NO Failover For (model/pipeline issues)
- Malformed model output
- Semantic extraction error
- Evidence validation failure
- Wrong activity classification
- Low confidence
- Schema violation

---

## Error Taxonomy

### Infrastructure/Provider Errors (FAILOVER)
```
HTTP_429
HTTP_500
HTTP_502
HTTP_503
HTTP_504
TIMEOUT
ECONNRESET
ECONNREFUSED
DNS_ERROR
NETWORK_ERROR
PROVIDER_UNAVAILABLE
```

### Authentication/Configuration (NO FAILOVER)
```
AUTH_FAILURE
INVALID_API_KEY
INVALID_ENDPOINT
INVALID_MODEL
BAD_REQUEST
```

### Model/Output Errors (NO FAILOVER)
```
MALFORMED_JSON
SCHEMA_VALIDATION_FAILURE
EMPTY_RESPONSE
SEMANTIC_EXTRACTION_FAILURE
EVIDENCE_FAILURE
LOW_CONFIDENCE
```

### Pipeline Errors (NO FAILOVER)
```
NORMALIZATION_FAILURE
FACILITY_RESOLUTION_FAILURE
FACTOR_RESOLUTION_FAILURE
CALCULATION_FAILURE
PERSISTENCE_FAILURE
```

---

## Provider Routing Policy

```
Document
    ↓
Primary Provider (NVIDIA)
    ↓
SUCCESS → Continue pipeline
    ↓
FAILURE (503/ECONNRESET/timeout)
    ↓
Bounded Retry (max 3, exponential backoff + jitter)
    ↓
STILL UNAVAILABLE
    ↓
Circuit Breaker OPEN → Route to Secondary
    ↓
Secondary Provider (OpenAI-compatible)
    ↓
SUCCESS/FAILURE → Continue with result
```

**Rules:**
- Maximum 3 attempts per provider
- Maximum 30s total retry time per document
- Respect `Retry-After` header when present

---

## Circuit Breaker

### States
```
CLOSED → Normal operation
OPEN → Failing, route to secondary
HALF_OPEN → Testing recovery
```

### Configuration
```typescript
{
  failureThreshold: 10,        // consecutive failures to open
  successThreshold: 3,         // successes in half-open to close
  timeoutMs: 30000,            // time before half-open
  halfOpenMaxRequests: 10      // probe limit in half-open
}
```

### Per-Document Circuit Breakers
- Each provider has independent circuit breaker
- Per-document state tracked in `ModelRegistry.documentStates`
- When primary OPEN → new requests route to secondary
- When secondary OPEN → both degraded, return errors

---

## Per-Document Failure Isolation

Each document tracks independent state:

```typescript
enum DocumentStage {
  PENDING,
  PRIMARY_RUNNING,
  PRIMARY_SUCCESS,
  PRIMARY_FAILED,
  SECONDARY_RUNNING,
  SECONDARY_SUCCESS,
  BOTH_FAILED,
  EXTRACTION_SUCCESS,
  EXTRACTION_FAILED,
  VALIDATION_FAILED,
  CALCULATION_SUCCESS,
  CALCULATION_FAILED
}
```

State machine ensures one document's failure never aborts another.

---

## Checkpointing

Persisted per-document:
```typescript
interface BenchmarkCheckpoint {
  benchmarkId: string;
  documentId: string;
  providerAttempts: number;
  primaryStatus: string;
  secondaryStatus: string;
  finalProvider: string;
  classificationStatus: string;
  extractionStatus: string;
  validationStatus: string;
  factorStatus: string;
  calculationStatus: string;
  errorType: string;
  lastError: string;
  timestamp: string;
}
```

Resume behavior:
- `SUCCESS` / `CALCULATION_SUCCESS` → skip
- `PROVIDER_FAILURE` → retry per policy
- `EXTRACTION_FAILURE` → rerun only if explicitly requested
- `VALIDATION_FAILURE` → preserve failure
- `BOTH_FAILED` → eligible for resumed provider attempt

---

## Provider Telemetry

Per-provider metrics:
```typescript
interface ProviderTelemetry {
  provider: AIProvider;
  model: string;
  requests: number;
  successfulRequests: number;
  failedRequests: number;
  error503Count: number;
  error429Count: number;
  error500Count: number;
  econnresetCount: number;
  timeoutCount: number;
  retryCount: number;
  retrySuccessCount: number;
  circuitOpenCount: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  firstAttemptSuccessRate: number;
  eventualSuccessRate: number;
  retryRecoveryRate: number;
  failoverRecoveryRate: number;
}
```

### Quality Separation
Each provider independently evaluated:
- **Reliability**: availability, 503 rate, latency
- **Model Quality**: Activity F1, field accuracy, evidence, hallucination

---

## Secondary Provider Configuration

### Required Environment Variables
```bash
# Secondary provider (OpenAI-compatible)
AI_PROVIDER_SECONDARY=openai
AI_BASE_URL_SECONDARY=https://api.openai.com/v1
AI_API_KEY_SECONDARY=sk-...
AI_MODEL_SECONDARY=gpt-4o-mini
AI_TIMEOUT_MS_SECONDARY=30000
AI_MAX_TOKENS_SECONDARY=4096
AI_TEMPERATURE_SECONDARY=0.1
```

### Provider Priority
1. NVIDIA Nemotron (priority: 10, default)
2. OpenAI-compatible (priority: 5, fallback)

---

## Benchmark Separation

For each metric, report:

| Category | Metric |
|----------|--------|
| **Total Documents** | 274 |
| **Provider-Success Documents** | N |
| **Model-Evaluable Documents** | N |
| **Pipeline-Completed Documents** | N |
| **Infrastructure Failures** | N |

This enables:
- `Model quality on available inference`
- `Production operational reliability`

---

## Implementation Status (5.7R)

| Component | Status |
|-----------|--------|
| Provider Registry | ✅ Complete |
| Primary Provider (NVIDIA) | ✅ Configured |
| Secondary Provider (OpenAI) | ⚠️ NOT CONFIGURED (no credentials) |
| Error Taxonomy | ✅ Complete |
| Routing Policy | ✅ Implemented |
| Bounded Retries | ✅ Implemented (3 attempts, exp backoff) |
| Circuit Breaker | ✅ Per-provider + per-document |
| Per-Document Isolation | ✅ Document state tracking |
| Checkpointing | ✅ Provider-aware state persistence |
| Telemetry | ✅ Separate reliability/quality metrics |
| Secondary Provider Config | ⚠️ Env vars present but commented |
| Failover Tests | ⚠️ Logic implemented, not executable (no secondary) |

---

## Next Steps (5.7S)

1. **Provider Failover** — Add secondary provider with automatic failover on 503/502/504
2. **Caching Layer** — Cache ML classifier predictions and frequent Nemotron responses
3. **Per-Document Circuit Breaker** — Isolate failures per document
4. **Full 274 Benchmark** — Execute with checkpointing on stabilized endpoint
5. **100-Document E2E** — Run production-style ingestion through CalculationEngine
6. **Factor/Calculation Regression** — Verify Top-1=100%, Wrong Factor=0%, determinism

---

## Next Steps

1. **Provider Failover** — Add secondary provider with automatic failover on 503/502/504
2. **Caching Layer** — Cache ML classifier predictions and frequent Nemotron responses
3. **Per-Document Circuit Breaker** — Isolate failures per document
4. **Full 274 Benchmark** — Execute with checkpointing on stabilized endpoint
5. **100-Document E2E** — Run production-style ingestion through CalculationEngine
6. **Factor/Calculation Regression** — Verify Top-1=100%, Wrong Factor=0%, determinism

**Success Criteria:**
- First-attempt Nemotron success rate ≥99%
- 274-document benchmark completes in <2 hours
- All production gates measured (no `NOT_MEASURED`)
- Activity F1 ≥95% on clean inferences

---

**End of Architecture Document**  
*Updated: 2026-09-22 (Milestone 5.7R)*