/**
 * ============================================================
 * AI MODEL GATEWAY - TELEMETRY
 * ============================================================
 * 
 * Structured telemetry for AI model operations.
 * Tracks requests, costs, latency, errors, and model performance.
 * ============================================================
 */

import { ModelTelemetry, CostTracking, ModelHealth } from './modelTypes';
import { safeQuery as query } from '../db/pool';

export interface TelemetryEvent {
  timestamp: string;
  eventType: 'request' | 'response' | 'error' | 'fallback' | 'cost' | 'health';
  provider: string;
  model: string;
  organizationId?: string;
  userId?: string;
  requestId?: string;
  data: Record<string, unknown>;
}

export interface ProviderMetrics {
  provider: string;
  model: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  fallbackRequests: number;
  totalLatencyMs: number;
  averageLatencyMs: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  errorRate: number;
  lastRequestAt?: string;
  errorsByCode: Record<string, number>;
}

export interface OrganizationMetrics {
  organizationId: string;
  totalRequests: number;
  totalTokens: number;
  estimatedCostUsd: number;
  requestsByRoute: Record<string, number>;
  requestsByProvider: Record<string, number>;
  averageLatencyMs: number;
  periodStart: string;
  periodEnd: string;
}

export class ModelTelemetryCollector {
  private events: TelemetryEvent[] = [];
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

  recordRequest(telemetry: ModelTelemetry): void {
    this.addEvent({
      timestamp: telemetry.timestamp,
      eventType: 'request',
      provider: telemetry.provider,
      model: telemetry.model,
      organizationId: telemetry.organizationId,
      userId: telemetry.userId,
      requestId: telemetry.requestId,
      data: {
        routingDecision: telemetry.routingDecision,
        inputTokens: telemetry.inputTokens,
        temperature: telemetry.temperature,
        promptVersion: telemetry.promptVersion,
        schemaVersion: telemetry.schemaVersion,
      },
    });
  }

  recordResponse(telemetry: ModelTelemetry): void {
    this.addEvent({
      timestamp: telemetry.timestamp,
      eventType: 'response',
      provider: telemetry.provider,
      model: telemetry.model,
      organizationId: telemetry.organizationId,
      userId: telemetry.userId,
      requestId: telemetry.requestId,
      data: {
        outputTokens: telemetry.outputTokens,
        latencyMs: telemetry.latencyMs,
        status: telemetry.status,
        fallbackUsed: telemetry.fallbackUsed,
        fallbackFrom: telemetry.fallbackFrom,
      },
    });
  }

  recordError(telemetry: ModelTelemetry): void {
    this.addEvent({
      timestamp: telemetry.timestamp,
      eventType: 'error',
      provider: telemetry.provider,
      model: telemetry.model,
      organizationId: telemetry.organizationId,
      userId: telemetry.userId,
      requestId: telemetry.requestId,
      data: {
        errorCode: telemetry.errorCode,
        fallbackUsed: telemetry.fallbackUsed,
        fallbackFrom: telemetry.fallbackFrom,
        latencyMs: telemetry.latencyMs,
      },
    });
  }

  recordFallback(telemetry: ModelTelemetry): void {
    this.addEvent({
      timestamp: telemetry.timestamp,
      eventType: 'fallback',
      provider: telemetry.provider,
      model: telemetry.model,
      organizationId: telemetry.organizationId,
      userId: telemetry.userId,
      requestId: telemetry.requestId,
      data: {
        fallbackFrom: telemetry.fallbackFrom,
        fallbackTo: telemetry.provider,
        latencyMs: telemetry.latencyMs,
      },
    });
  }

  recordCost(telemetry: ModelTelemetry, costUsd: number): void {
    this.addEvent({
      timestamp: telemetry.timestamp,
      eventType: 'cost',
      provider: telemetry.provider,
      model: telemetry.model,
      organizationId: telemetry.organizationId,
      userId: telemetry.userId,
      requestId: telemetry.requestId,
      data: {
        inputTokens: telemetry.inputTokens,
        outputTokens: telemetry.outputTokens,
        estimatedCostUsd: costUsd,
      },
    });
  }

  recordHealth(health: ModelHealth): void {
    this.addEvent({
      timestamp: new Date().toISOString(),
      eventType: 'health',
      provider: health.provider,
      model: health.model,
      data: {
        status: health.status,
        latencyMs: health.latencyMs,
        errorRate: health.errorRate,
        consecutiveFailures: health.consecutiveFailures,
      },
    });
  }

  private addEvent(event: TelemetryEvent): void {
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
      console.error('[ModelTelemetry] Failed to persist events:', error);
      this.events.unshift(...toFlush);
    }
  }

  private async persistEvents(events: TelemetryEvent[]): Promise<void> {
    const values: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;
    
    for (const event of events) {
      values.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3}, $${paramIndex+4}, $${paramIndex+5}, $${paramIndex+6}, $${paramIndex+7})`);
      params.push(
        event.timestamp,
        event.eventType,
        event.provider,
        event.model,
        event.organizationId,
        event.userId,
        event.requestId,
        JSON.stringify(event.data)
      );
      paramIndex += 8;
    }
    
    await query(
      `INSERT INTO ai_telemetry_events (
        timestamp, event_type, provider, model, organization_id, user_id, request_id, data
      ) VALUES ${values.join(', ')}`,
      params
    );
  }

  getProviderMetrics(provider?: string, since?: Date): ProviderMetrics[] {
    let filtered = this.events.filter(e => e.eventType === 'request' || e.eventType === 'response' || e.eventType === 'error');
    
    if (provider) {
      filtered = filtered.filter(e => e.provider === provider);
    }
    
    if (since) {
      filtered = filtered.filter(e => new Date(e.timestamp) >= since);
    }
    
    const byProvider = new Map<string, ProviderMetrics>();
    
    for (const event of filtered) {
      const key = `${event.provider}:${event.model}`;
      let metrics = byProvider.get(key);
      
      if (!metrics) {
        metrics = {
          provider: event.provider,
          model: event.model,
          totalRequests: 0,
          successfulRequests: 0,
          failedRequests: 0,
          fallbackRequests: 0,
          totalLatencyMs: 0,
          averageLatencyMs: 0,
          totalInputTokens: 0,
          totalOutputTokens: 0,
          totalTokens: 0,
          estimatedCostUsd: 0,
          errorRate: 0,
          errorsByCode: {},
        };
        byProvider.set(key, metrics);
      }
      
      if (event.eventType === 'request') {
        metrics.totalRequests++;
        metrics.totalInputTokens += (event.data.inputTokens as number) || 0;
      } else if (event.eventType === 'response') {
        metrics.successfulRequests++;
        metrics.totalOutputTokens += (event.data.outputTokens as number) || 0;
        metrics.totalLatencyMs += (event.data.latencyMs as number) || 0;
        if (event.data.fallbackUsed) {
          metrics.fallbackRequests++;
        }
      } else if (event.eventType === 'error') {
        metrics.failedRequests++;
        const errorCode = event.data.errorCode as string || 'UNKNOWN';
        metrics.errorsByCode[errorCode] = (metrics.errorsByCode[errorCode] || 0) + 1;
      }
    }
    
    // Calculate derived metrics
    for (const metrics of byProvider.values()) {
      metrics.totalTokens = metrics.totalInputTokens + metrics.totalOutputTokens;
      metrics.averageLatencyMs = metrics.successfulRequests > 0 
        ? metrics.totalLatencyMs / metrics.successfulRequests 
        : 0;
      metrics.errorRate = metrics.totalRequests > 0 
        ? metrics.failedRequests / metrics.totalRequests 
        : 0;
      metrics.lastRequestAt = filtered
        .filter(e => `${e.provider}:${e.model}` === `${metrics.provider}:${metrics.model}`)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0]?.timestamp;
    }
    
    return Array.from(byProvider.values());
  }

  getOrganizationMetrics(organizationId: string, since?: Date): OrganizationMetrics {
    let filtered = this.events.filter(e => e.organizationId === organizationId);
    
    if (since) {
      filtered = filtered.filter(e => new Date(e.timestamp) >= since);
    }
    
    const requests = filtered.filter(e => e.eventType === 'request');
    const responses = filtered.filter(e => e.eventType === 'response');
    const errors = filtered.filter(e => e.eventType === 'error');
    
    const requestsByRoute: Record<string, number> = {};
    const requestsByProvider: Record<string, number> = {};
    let totalLatency = 0;
    let responseCount = 0;
    let totalTokens = 0;
    let estimatedCost = 0;
    
    for (const event of requests) {
      const route = (event.data.routingDecision as string) || 'unknown';
      requestsByRoute[route] = (requestsByRoute[route] || 0) + 1;
      requestsByProvider[event.provider] = (requestsByProvider[event.provider] || 0) + 1;
    }
    
    for (const event of responses) {
      totalLatency += (event.data.latencyMs as number) || 0;
      totalTokens += ((event.data.outputTokens as number) || 0) + ((event.data.inputTokens as number) || 0);
      responseCount++;
    }
    
    for (const event of filtered.filter(e => e.eventType === 'cost')) {
      estimatedCost += (event.data.estimatedCostUsd as number) || 0;
    }
    
    return {
      organizationId,
      totalRequests: requests.length,
      totalTokens,
      estimatedCostUsd: estimatedCost,
      requestsByRoute,
      requestsByProvider,
      averageLatencyMs: responseCount > 0 ? totalLatency / responseCount : 0,
      periodStart: since?.toISOString() || new Date(Date.now() - 86400000).toISOString(),
      periodEnd: new Date().toISOString(),
    };
  }

  getRecentEvents(limit = 100): TelemetryEvent[] {
    return this.events.slice(-limit).reverse();
  }

  getErrorRate(provider?: string, windowMs = 300000): number {
    const since = new Date(Date.now() - windowMs);
    const filtered = this.events.filter(e => 
      new Date(e.timestamp) >= since && 
      (e.eventType === 'request' || e.eventType === 'error') &&
      (!provider || e.provider === provider)
    );
    
    const total = filtered.filter(e => e.eventType === 'request').length;
    const errors = filtered.filter(e => e.eventType === 'error').length;
    
    return total > 0 ? errors / total : 0;
  }

  shutdown(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    this.flush();
  }
}

export const modelTelemetry = new ModelTelemetryCollector();

export async function getProviderMetricsFromDB(
  provider?: string,
  since?: Date
): Promise<ProviderMetrics[]> {
  let sql = `
    SELECT 
      provider,
      model,
      COUNT(*) FILTER (WHERE event_type = 'request') as total_requests,
      COUNT(*) FILTER (WHERE event_type = 'response') as successful_requests,
      COUNT(*) FILTER (WHERE event_type = 'error') as failed_requests,
      COUNT(*) FILTER (WHERE event_type = 'fallback') as fallback_requests,
      AVG((data->>'latencyMs')::int) FILTER (WHERE event_type = 'response') as avg_latency_ms,
      SUM((data->>'inputTokens')::int) FILTER (WHERE event_type = 'request') as total_input_tokens,
      SUM((data->>'outputTokens')::int) FILTER (WHERE event_type = 'response') as total_output_tokens,
      SUM((data->>'estimatedCostUsd')::float) FILTER (WHERE event_type = 'cost') as estimated_cost_usd,
      MAX(timestamp) as last_request_at
    FROM ai_telemetry_events
    WHERE 1=1
  `;
  
  const params: unknown[] = [];
  let paramIndex = 1;
  
  if (provider) {
    sql += ` AND provider = $${paramIndex}`;
    params.push(provider);
    paramIndex++;
  }
  
  if (since) {
    sql += ` AND timestamp >= $${paramIndex}`;
    params.push(since.toISOString());
    paramIndex++;
  }
  
  sql += ` GROUP BY provider, model`;
  
  const { rows } = await query(sql, params);
  
  return rows.map(row => ({
    provider: row.provider,
    model: row.model,
    totalRequests: parseInt(row.total_requests, 10),
    successfulRequests: parseInt(row.successful_requests, 10),
    failedRequests: parseInt(row.failed_requests, 10),
    fallbackRequests: parseInt(row.fallback_requests, 10),
    totalLatencyMs: 0,
    averageLatencyMs: parseFloat(row.avg_latency_ms) || 0,
    totalInputTokens: parseInt(row.total_input_tokens, 10) || 0,
    totalOutputTokens: parseInt(row.total_output_tokens, 10) || 0,
    totalTokens: (parseInt(row.total_input_tokens, 10) || 0) + (parseInt(row.total_output_tokens, 10) || 0),
    estimatedCostUsd: parseFloat(row.estimated_cost_usd) || 0,
    errorRate: parseInt(row.total_requests, 10) > 0 
      ? parseInt(row.failed_requests, 10) / parseInt(row.total_requests, 10) 
      : 0,
    lastRequestAt: row.last_request_at,
    errorsByCode: {},
  }));
}

export async function getOrganizationMetricsFromDB(
  organizationId: string,
  since?: Date
): Promise<OrganizationMetrics> {
  const sql = `
    SELECT 
      COUNT(*) FILTER (WHERE event_type = 'request') as total_requests,
      SUM((data->>'inputTokens')::int + (data->>'outputTokens')::int) as total_tokens,
      SUM((data->>'estimatedCostUsd')::float) as estimated_cost_usd,
      AVG((data->>'latencyMs')::int) FILTER (WHERE event_type = 'response') as avg_latency_ms,
      jsonb_object_agg(route, count) as requests_by_route,
      jsonb_object_agg(provider, count) as requests_by_provider
    FROM (
      SELECT 
        event_type,
        provider,
        data,
        (data->>'routingDecision') as route
      FROM ai_telemetry_events
      WHERE organization_id = $1
      ${since ? 'AND timestamp >= $2' : ''}
    ) sub
  `;
  
  const params = [organizationId];
  if (since) params.push(since.toISOString());
  
  const { rows } = await query(sql, params);
  const row = rows[0];
  
  return {
    organizationId,
    totalRequests: parseInt(row.total_requests, 10) || 0,
    totalTokens: parseInt(row.total_tokens, 10) || 0,
    estimatedCostUsd: parseFloat(row.estimated_cost_usd) || 0,
    requestsByRoute: row.requests_by_route || {},
    requestsByProvider: row.requests_by_provider || {},
    averageLatencyMs: parseFloat(row.avg_latency_ms) || 0,
    periodStart: since?.toISOString() || new Date(Date.now() - 86400000).toISOString(),
    periodEnd: new Date().toISOString(),
  };
}