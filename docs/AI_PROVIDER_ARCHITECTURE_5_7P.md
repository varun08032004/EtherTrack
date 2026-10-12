# AI Provider Architecture — Milestone 5.7P

## Overview

This document describes the AI provider architecture for EtherTrack's carbon intelligence pipeline, including primary/secondary provider routing, failover policies, circuit breaking, and telemetry.

---

## Current State (Pre-5.7P)

### Primary Provider
- **Provider**: NVIDIA Nemotron 3 Ultra
- **Endpoint**: `https://integrate.api.nvidia.com/v1`
- **Model**: `nvidia/nemotron-3-ultra-550b-a55b`
- **Type**: `nvidia`
- **Status**: Configured but unreliable (~55% HTTP 503, ~3% ECONNRESET)

### Secondary Provider
- **Provider**: OpenAI-compatible (not configured)
- **Status**: `SECONDARY_PROVIDER_NOT_CONFIGURED`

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
    ├── Try requested provider (or highest priority)
    │   ├── Success → return
    │   └── Failure (retryable) → wait → try next provider
    │   └── Failure (non-retryable) → throw
    ↓
Response + Telemetry
```

---

## Target Architecture (5.7P)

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
Bounded Retry (max 3 attempts, exponential backoff + jitter)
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

### Retryable (Provider Availability)
- `PROVIDER_503` - Service Unavailable
- `PROVIDER_429` - Rate Limited
- `PROVIDER_500` - Transient Server Error
- `PROVIDER_502` - Bad Gateway
- `PROVIDER_504` - Gateway Timeout
- `PROVIDER_TIMEOUT` - Request timeout
- `PROVIDER_ECONNRESET` - Connection reset
- `PROVIDER_NETWORK` - Network error

### Non-Retryable (Model/Pipeline)
- `MODEL_MALFORMED_OUTPUT` - Invalid JSON/schema
- `MODEL_SCHEMA_ERROR` - Contract violation
- `MODEL_SEMANTIC_ERROR` - Wrong extraction
- `PROVIDER_AUTH` - Invalid API key
- `PROVIDER_BAD_REQUEST` - Invalid request

---

## Retry Policy

```
Attempt 1 (immediate)
    ↓
Failure (retryable) → wait 2-4s + jitter
    ↓
Attempt 2
    ↓
Failure (retryable) → wait 4-8s + jitter
    ↓
Attempt 3
    ↓
Failure → Provider Failover
```

### Limits
- Max 3 attempts per provider
- Max 30s total retry time per document
- Respect `Retry-After` header when present

---

## Circuit Breaker

### States
- `CLOSED` - Normal operation
- `OPEN` - Failing, route to secondary
- `HALF_OPEN` - Testing recovery

### Configuration
```typescript
{
  failureThreshold: 5,        // consecutive failures to open
  successThreshold: 3,        // successes in half-open to close
  timeoutMs: 30000,           // time before half-open
  halfOpenMaxRequests: 3      // probe limit in half-open
}
```

### Per-Provider Circuit Breakers
- Each provider has independent circuit breaker
- Global state tracked in `ModelRegistry`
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

## Implementation Priority

1. **Provider Architecture Doc** ✓ (this doc)
2. **Secondary Provider Env Config** - Add env vars for OpenAI-compatible
3. **Provider Abstraction** - Ensure both providers implement common interface
4. **Routing Policy** - Implement explicit primary/secondary with error taxonomy
5. **Retry Policy** - Bounded with exponential backoff + jitter
6. **Circuit Breaker** - Per-provider with per-document isolation
7. **Checkpointing** - Provider-aware state persistence
8. **Telemetry** - Separate reliability vs quality metrics
9. **Regressions** - Classifier, petrol/LPG, freight
10. **Full 274 Benchmark** - With clean separation
11. **100-Doc E2E** - Production path
12. **Production Gates** - Final evaluation

---

## Next Steps

1. Add secondary provider environment variables to `.env`
2. Update `loadProvidersFromEnv()` to register both providers
3. Enhance `ModelRegistry.chat()` with explicit routing policy
4. Add provider error taxonomy to `modelErrors.ts`
5. Implement per-document circuit breaker state
9. Add checkpointing provider fields
10. Run regressions
11. Run 274 benchmark with failover
12. Run 100-doc E2E
13. Final production gates evaluation