/**
 * ============================================================
 * ML INGESTION - TELEMETRY
 * ============================================================
 * 
 * Structured telemetry for ML model operations.
 * Tracks inferences, model performance, and drift.
 * ============================================================
 */

import { MLInferenceEvent, MLModelMetadata } from './mlTypes';
import { safeQuery as query } from '../../db/pool';

export interface MLTelemetryEvent {
  timestamp: string;
  eventType: 'inference' | 'training' | 'deployment' | 'drift_check' | 'health';
  modelName: string;
  modelVersion: string;
  modelType: string;
  organizationId?: string;
  userId?: string;
  requestId?: string;
  data: Record<string, unknown>;
}

export interface ModelPerformanceMetrics {
  modelId: string;
  modelName: string;
  modelVersion: string;
  periodStart: string;
  periodEnd: string;
  totalInferences: number;
  successfulInferences: number;
  failedInferences: number;
  averageLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  averageConfidence: number;
  confidenceDistribution: {
    high: number;    // >= 0.9
    medium: number;  // 0.7-0.9
    low: number;     // 0.5-0.7
    veryLow: number; // < 0.5
  };
  predictionDistribution: Record<string, number>;
  errorRate: number;
  errorsByCode: Record<string, number>;
  driftScore?: number;
}

export interface OrganizationMLMetrics {
  organizationId: string;
  periodStart: string;
  periodEnd: string;
  totalInferences: number;
  inferencesByModel: Record<string, number>;
  inferencesByRoute: Record<string, number>;
  averageLatencyMs: number;
  averageConfidence: number;
  estimatedCostUsd: number;
}

export class MLTelemetryCollector {
  private events: MLTelemetryEvent[] = [];
  private maxEvents = 10000;
  private flushInterval: NodeJS.Timeout | null = null;
  private flushIntervalMs = 10000; // 10 seconds

  constructor() {
    this.startFlush();
  }

  private startFlush(): void {
    this.flushInterval = setInterval(async () => {
      await this.flush();
    }, this.flushIntervalMs);
  }

  recordInference(event: MLInferenceEvent): void {
    this.addEvent({
      timestamp: event.timestamp,
      eventType: 'inference',
      modelName: event.modelName,
      modelVersion: event.modelVersion,
      modelType: event.modelId.split('_')[0], // Extract model type from ID
      organizationId: event.organizationId,
      userId: event.userId,
      requestId: event.requestId,
      data: {
        latencyMs: event.latencyMs,
        confidence: event.confidence,
        predictedActivity: event.output.predictedActivity,
        scope: event.output.scope,
        category: event.output.category,
        status: event.status,
        errorCode: event.errorCode,
      },
    });
  }

  recordTraining(modelName: string, modelVersion: string, modelType: string, metrics: any): void {
    this.addEvent({
      timestamp: new Date().toISOString(),
      eventType: 'training',
      modelName,
      modelVersion,
      modelType,
      data: metrics,
    });
  }

  recordDeployment(modelName: string, modelVersion: string, modelType: string, deployedBy: string): void {
    this.addEvent({
      timestamp: new Date().toISOString(),
      eventType: 'deployment',
      modelName,
      modelVersion,
      modelType,
      data: { deployedBy },
    });
  }

  recordDriftCheck(modelName: string, modelVersion: string, modelType: string, driftScore: number): void {
    this.addEvent({
      timestamp: new Date().toISOString(),
      eventType: 'drift_check',
      modelName,
      modelVersion,
      modelType,
      data: { driftScore },
    });
  }

  recordHealth(modelName: string, modelVersion: string, modelType: string, health: any): void {
    this.addEvent({
      timestamp: new Date().toISOString(),
      eventType: 'health',
      modelName,
      modelVersion,
      modelType,
      data: health,
    });
  }

  private addEvent(event: MLTelemetryEvent): void {
    this.events.push(event);
    
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(-this.maxEvents);
    }
  }

  async flush(): Promise<void> {
    if (this.events.length === 0) return;
    
    const toFlush = [...this.events];
    this.events = [];
    
    try {
      await this.persistEvents(toFlush);
    } catch (error) {
      console.error('[MLTelemetry] Failed to persist events:', error);
      this.events.unshift(...toFlush);
    }
  }

  private async persistEvents(events: MLTelemetryEvent[]): Promise<void> {
    const values: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;
    
    for (const event of events) {
      values.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3}, $${paramIndex+4}, $${paramIndex+5}, $${paramIndex+6}, $${paramIndex+7}, $${paramIndex+8})`);
      params.push(
        event.timestamp,
        event.eventType,
        event.modelName,
        event.modelVersion,
        event.modelType,
        event.organizationId,
        event.userId,
        event.requestId,
        JSON.stringify(event.data)
      );
      paramIndex += 9;
    }
    
    await query(
      `INSERT INTO ml_telemetry_events (
        timestamp, event_type, model_name, model_version, model_type, organization_id, user_id, request_id, data
      ) VALUES ${values.join(', ')}`,
      params
    );
  }

  getModelPerformance(
    modelName: string,
    modelVersion: string,
    since?: Date
  ): ModelPerformanceMetrics {
    let filtered = this.events.filter(e => 
      e.modelName === modelName && 
      e.modelVersion === modelVersion &&
      e.eventType === 'inference'
    );
    
    if (since) {
      filtered = filtered.filter(e => new Date(e.timestamp) >= since);
    }
    
    const successful = filtered.filter(e => e.data.status === 'success');
    const failed = filtered.filter(e => e.data.status === 'error');
    const latencies = successful.map(e => e.data.latencyMs as number).sort((a, b) => a - b);
    const confidences = successful.map(e => e.data.confidence as number);
    const predictions = successful.map(e => e.data.predictedActivity as string);
    
    return {
      modelId: `${modelName}_${modelVersion}`,
      modelName,
      modelVersion,
      periodStart: since?.toISOString() || new Date(Date.now() - 86400000).toISOString(),
      periodEnd: new Date().toISOString(),
      totalInferences: filtered.length,
      successfulInferences: successful.length,
      failedInferences: failed.length,
      averageLatencyMs: latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0,
      p50LatencyMs: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.5)] : 0,
      p95LatencyMs: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.95)] : 0,
      p99LatencyMs: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.99)] : 0,
      averageConfidence: confidences.length > 0 ? confidences.reduce((a, b) => a + b, 0) / confidences.length : 0,
      confidenceDistribution: {
        high: confidences.filter(c => c >= 0.9).length,
        medium: confidences.filter(c => c >= 0.7 && c < 0.9).length,
        low: confidences.filter(c => c >= 0.5 && c < 0.7).length,
        veryLow: confidences.filter(c => c < 0.5).length,
      },
      predictionDistribution: predictions.reduce((acc, p) => {
        acc[p] = (acc[p] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      errorRate: filtered.length > 0 ? failed.length / filtered.length : 0,
      errorsByCode: failed.reduce((acc, e) => {
        const code = e.data.errorCode as string || 'UNKNOWN';
        acc[code] = (acc[code] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  getOrganizationMetrics(organizationId: string, since?: Date): OrganizationMLMetrics {
    let filtered = this.events.filter(e => e.organizationId === organizationId && e.eventType === 'inference');
    
    if (since) {
      filtered = filtered.filter(e => new Date(e.timestamp) >= since);
    }
    
    const inferencesByModel: Record<string, number> = {};
    const inferencesByRoute: Record<string, number> = {};
    let totalLatency = 0;
    let totalConfidence = 0;
    let count = 0;
    
    for (const event of filtered) {
      inferencesByModel[`${event.modelName}:${event.modelVersion}`] = (inferencesByModel[`${event.modelName}:${event.modelVersion}`] || 0) + 1;
      totalLatency += (event.data.latencyMs as number) || 0;
      totalConfidence += (event.data.confidence as number) || 0;
      count++;
    }
    
    return {
      organizationId,
      periodStart: since?.toISOString() || new Date(Date.now() - 86400000).toISOString(),
      periodEnd: new Date().toISOString(),
      totalInferences: filtered.length,
      inferencesByModel,
      inferencesByRoute,
      averageLatencyMs: count > 0 ? totalLatency / count : 0,
      averageConfidence: count > 0 ? totalConfidence / count : 0,
      estimatedCostUsd: 0, // ML is typically cheaper than LLM
    };
  }

  getRecentEvents(limit = 100): MLTelemetryEvent[] {
    return this.events.slice(-limit).reverse();
  }

  shutdown(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    this.flush();
  }
}

export const mlTelemetry = new MLTelemetryCollector();

export async function getModelPerformanceFromDB(
  modelName: string,
  modelVersion: string,
  since?: Date
): Promise<ModelPerformanceMetrics> {
  let sql = `
    SELECT 
      COUNT(*) as total_inferences,
      COUNT(*) FILTER (WHERE data->>'status' = 'success') as successful,
      COUNT(*) FILTER (WHERE data->>'status' = 'error') as failed,
      AVG((data->>'latencyMs')::int) as avg_latency,
      PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY (data->>'latencyMs')::int) as p50_latency,
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY (data->>'latencyMs')::int) as p95_latency,
      PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY (data->>'latencyMs')::int) as p99_latency,
      AVG((data->>'confidence')::float) as avg_confidence,
      COUNT(*) FILTER (WHERE (data->>'confidence')::float >= 0.9) as high_conf,
      COUNT(*) FILTER (WHERE (data->>'confidence')::float >= 0.7 AND (data->>'confidence')::float < 0.9) as med_conf,
      COUNT(*) FILTER (WHERE (data->>'confidence')::float >= 0.5 AND (data->>'confidence')::float < 0.7) as low_conf,
      COUNT(*) FILTER (WHERE (data->>'confidence')::float < 0.5) as very_low_conf,
      jsonb_object_agg(pred, cnt) as pred_dist,
      jsonb_object_agg(ecode, cnt) as err_dist
    FROM (
      SELECT 
        data,
        data->>'predictedActivity' as pred,
        data->>'errorCode' as ecode
      FROM ml_telemetry_events
      WHERE model_name = $1 AND model_version = $2 AND event_type = 'inference'
      ${since ? 'AND timestamp >= $3' : ''}
    ) sub
  `;
  
  const params = [modelName, modelVersion];
  if (since) params.push(since.toISOString());
  
  const { rows } = await query(sql, params);
  const row = rows[0];
  
  return {
    modelId: `${modelName}_${modelVersion}`,
    modelName,
    modelVersion,
    periodStart: since?.toISOString() || new Date(Date.now() - 86400000).toISOString(),
    periodEnd: new Date().toISOString(),
    totalInferences: parseInt(row.total_inferences, 10) || 0,
    successfulInferences: parseInt(row.successful, 10) || 0,
    failedInferences: parseInt(row.failed, 10) || 0,
    averageLatencyMs: parseFloat(row.avg_latency) || 0,
    p50LatencyMs: parseFloat(row.p50_latency) || 0,
    p95LatencyMs: parseFloat(row.p95_latency) || 0,
    p99LatencyMs: parseFloat(row.p99_latency) || 0,
    averageConfidence: parseFloat(row.avg_confidence) || 0,
    confidenceDistribution: {
      high: parseInt(row.high_conf, 10) || 0,
      medium: parseInt(row.med_conf, 10) || 0,
      low: parseInt(row.low_conf, 10) || 0,
      veryLow: parseInt(row.very_low_conf, 10) || 0,
    },
    predictionDistribution: row.pred_dist || {},
    errorRate: parseInt(row.total_inferences, 10) > 0 ? parseInt(row.failed, 10) / parseInt(row.total_inferences, 10) : 0,
    errorsByCode: row.err_dist || {},
  };
}

export async function getOrganizationMLMetricsFromDB(
  organizationId: string,
  since?: Date
): Promise<OrganizationMLMetrics> {
  const sql = `
    SELECT 
      COUNT(*) as total_inferences,
      AVG((data->>'latencyMs')::int) as avg_latency,
      AVG((data->>'confidence')::float) as avg_confidence,
      jsonb_object_agg(model, cnt) as by_model
    FROM (
      SELECT 
        data,
        model_name || ':' || model_version as model
      FROM ml_telemetry_events
      WHERE organization_id = $1 AND event_type = 'inference'
      ${since ? 'AND timestamp >= $2' : ''}
    ) sub
  `;
  
  const params = [organizationId];
  if (since) params.push(since.toISOString());
  
  const { rows } = await query(sql, params);
  const row = rows[0];
  
  return {
    organizationId,
    periodStart: since?.toISOString() || new Date(Date.now() - 86400000).toISOString(),
    periodEnd: new Date().toISOString(),
    totalInferences: parseInt(row.total_inferences, 10) || 0,
    inferencesByModel: row.by_model || {},
    inferencesByRoute: {},
    averageLatencyMs: parseFloat(row.avg_latency) || 0,
    averageConfidence: parseFloat(row.avg_confidence) || 0,
    estimatedCostUsd: 0,
  };
}