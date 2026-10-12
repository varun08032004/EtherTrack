/**
 * ============================================================
 * ML INGESTION - MODEL REGISTRY
 * ============================================================
 * 
 * Central registry for managing ML models.
 * Handles versioning, deployment, and model lifecycle.
 * ============================================================
 */

import {
  MLModelRegistryEntry,
  MLModelMetadata,
  MLModelArtifact,
  MLModelType,
  MLTrainingConfig,
  MLTrainingResult,
  MLInferenceEvent,
} from '../mlTypes';
import { safeQuery as query } from '../../db/pool';
import { ActivityClassifierML } from './activityClassifierML';
import { MLTrainingPipeline } from './training/trainer';

export class MLModelRegistry {
  private models: Map<string, MLModelRegistryEntry> = new Map();
  private activeModels: Map<MLModelType, string> = new Map(); // modelType -> modelId

  /**
   * Register a new model version
   */
  async registerModel(
    metadata: MLModelMetadata,
    artifact: MLModelArtifact,
    createdBy: string
  ): Promise<string> {
    const modelId = `${metadata.modelName}_${metadata.modelVersion}`;
    
    // Save artifact to storage
    const artifactPath = await this.saveArtifact(modelId, artifact);
    
    const entry: MLModelRegistryEntry = {
      id: modelId,
      modelName: metadata.modelName,
      modelVersion: metadata.modelVersion,
      modelType: metadata.modelType,
      status: 'ready',
      metadata,
      artifactPath,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy,
    };
    
    this.models.set(modelId, entry);
    
    // Persist to database
    await this.persistModel(entry);
    
    return modelId;
  }

  /**
   * Deploy a model version (make it active for inference)
   */
  async deployModel(modelId: string): Promise<void> {
    const entry = this.models.get(modelId);
    if (!entry) {
      throw new Error(`Model ${modelId} not found`);
    }
    
    // Archive current active model of same type
    const currentActive = this.activeModels.get(entry.modelType);
    if (currentActive && currentActive !== modelId) {
      await this.archiveModel(currentActive);
    }
    
    entry.status = 'deployed';
    entry.deployedAt = new Date().toISOString();
    entry.updatedAt = new Date().toISOString();
    
    this.activeModels.set(entry.modelType, modelId);
    await this.persistModel(entry);
  }

  /**
   * Archive a model version
   */
  async archiveModel(modelId: string): Promise<void> {
    const entry = this.models.get(modelId);
    if (!entry) {
      throw new Error(`Model ${modelId} not found`);
    }
    
    entry.status = 'archived';
    entry.archivedAt = new Date().toISOString();
    entry.updatedAt = new Date().toISOString();
    
    if (this.activeModels.get(entry.modelType) === modelId) {
      this.activeModels.delete(entry.modelType);
    }
    
    await this.persistModel(entry);
  }

  /**
   * Get active model for a type
   */
  getActiveModel(modelType: MLModelType): MLModelRegistryEntry | null {
    const modelId = this.activeModels.get(modelType);
    return modelId ? this.models.get(modelId) || null : null;
  }

  /**
   * Get model by ID
   */
  getModel(modelId: string): MLModelRegistryEntry | null {
    return this.models.get(modelId) || null;
  }

  /**
   * List all models
   */
  listModels(filter?: { modelType?: MLModelType; status?: string }): MLModelRegistryEntry[] {
    return Array.from(this.models.values()).filter(m => {
      if (filter?.modelType && m.modelType !== filter.modelType) return false;
      if (filter?.status && m.status !== filter.status) return false;
      return true;
    });
  }

  /**
   * Load model into memory for inference
   */
  async loadModelForInference(modelType: MLModelType): Promise<ActivityClassifierML | null> {
    const entry = this.getActiveModel(modelType);
    if (!entry) return null;
    
    const classifier = new ActivityClassifierML();
    
    // Load artifact from path
    try {
      const fs = await import('fs');
      const data = fs.readFileSync(entry.artifactPath, 'utf-8');
      const artifact = JSON.parse(data) as MLModelArtifact;
      classifier.loadArtifact(artifact);
    } catch (error) {
      console.warn('[MLModelRegistry] Could not load artifact, using default:', error);
      await classifier.initialize();
    }
    
    return classifier;
  }

  /**
   * Record inference event
   */
  async recordInference(event: MLInferenceEvent): Promise<void> {
    try {
      await query(
        `INSERT INTO ml_inference_events (
          id, model_id, model_name, model_version, organization_id, user_id,
          request_id, input_hash, output, latency_ms, confidence, timestamp, status, error_code
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          event.id,
          event.modelId,
          event.modelName,
          event.modelVersion,
          event.organizationId,
          event.userId,
          event.requestId,
          event.inputHash,
          JSON.stringify(event.output),
          event.latencyMs,
          event.confidence,
          event.timestamp,
          event.status,
          event.errorCode,
        ]
      );
    } catch (error) {
      console.error('[MLModelRegistry] Failed to record inference:', error);
    }
  }

  /**
   * Get inference history for a model
   */
  async getInferenceHistory(modelId: string, limit = 100): Promise<MLInferenceEvent[]> {
    try {
      const { rows } = await query(
        `SELECT * FROM ml_inference_events 
         WHERE model_id = $1 
         ORDER BY timestamp DESC 
         LIMIT $2`,
        [modelId, limit]
      );
      return rows.map(r => ({
        ...r,
        output: r.output as any,
      }));
    } catch (error) {
      console.error('[MLModelRegistry] Failed to get inference history:', error);
      return [];
    }
  }

  private async saveArtifact(modelId: string, artifact: MLModelArtifact): Promise<string> {
    const fs = await import('fs');
    const path = await import('path');
    
    const artifactDir = path.join(process.cwd(), 'ml-artifacts');
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
    
    const artifactPath = path.join(artifactDir, `${modelId}.json`);
    fs.writeFileSync(artifactPath, JSON.stringify(artifact, null, 2));
    
    return artifactPath;
  }

  private async persistModel(entry: MLModelRegistryEntry): Promise<void> {
    try {
      await query(
        `INSERT INTO ml_model_registry (
          id, model_name, model_version, model_type, status, metadata, artifact_path,
          created_at, updated_at, created_by, deployed_at, archived_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          metadata = EXCLUDED.metadata,
          artifact_path = EXCLUDED.artifact_path,
          updated_at = EXCLUDED.updated_at,
          deployed_at = EXCLUDED.deployed_at,
          archived_at = EXCLUDED.archived_at`,
        [
          entry.id,
          entry.modelName,
          entry.modelVersion,
          entry.modelType,
          entry.status,
          JSON.stringify(entry.metadata),
          entry.artifactPath,
          entry.createdAt,
          entry.updatedAt,
          entry.createdBy,
          entry.deployedAt,
          entry.archivedAt,
        ]
      );
    } catch (error) {
      console.error('[MLModelRegistry] Failed to persist model:', error);
    }
  }

  /**
   * Load all models from database on startup
   */
  async loadFromDatabase(): Promise<void> {
    try {
      const { rows } = await query(
        `SELECT * FROM ml_model_registry ORDER BY created_at`
      );
      
      for (const row of rows) {
        const entry: MLModelRegistryEntry = {
          id: row.id,
          modelName: row.model_name,
          modelVersion: row.model_version,
          modelType: row.model_type,
          status: row.status,
          metadata: row.metadata,
          artifactPath: row.artifact_path,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          createdBy: row.created_by,
          deployedAt: row.deployed_at,
          archivedAt: row.archived_at,
        };
        
        this.models.set(entry.id, entry);
        
        if (entry.status === 'deployed') {
          this.activeModels.set(entry.modelType, entry.id);
        }
      }
      
      console.log(`[MLModelRegistry] Loaded ${rows.length} models from database`);
    } catch (error) {
      console.warn('[MLModelRegistry] Could not load models from database:', error);
    }
  }
}

export const mlModelRegistry = new MLModelRegistry();