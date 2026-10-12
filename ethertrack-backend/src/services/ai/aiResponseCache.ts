/**
 * ============================================================
 * AI RESPONSE CACHE - Safe Response Caching
 * ============================================================
 * 
 * Provides safe caching for AI responses with proper versioning
 * to prevent benchmark contamination and stale results.
 * ============================================================
 */

import { createHash } from 'crypto';

interface CacheEntry<T> {
  value: T;
  createdAt: number;
  modelVersion: string;
  promptVersion: string;
  schemaVersion: string;
  extractionVersion: string;
  hits: number;
}

interface CacheConfig {
  maxSize: number;
  ttlMs: number;
  enableClassifierCache: boolean;
  enableExtractionCache: boolean;
}

const DEFAULT_CONFIG: CacheConfig = {
  maxSize: 1000,
  ttlMs: 24 * 60 * 60 * 1000, // 24 hours
  enableClassifierCache: true,
  enableExtractionCache: true,
};

export class AIResponseCache {
  private classifierCache = new Map<string, CacheEntry<any>>();
  private extractionCache = new Map<string, CacheEntry<any>>();
  private config: CacheConfig;
  private stats = {
    classifierHits: 0,
    classifierMisses: 0,
    extractionHits: 0,
    extractionMisses: 0,
    evictions: 0,
  };

  constructor(config: Partial<CacheConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Generate cache key for classifier
   */
  private getClassifierCacheKey(
    documentHash: string,
    classifierVersion: string,
    taxonomyVersion: string
  ): string {
    return `classifier:${classifierVersion}:${taxonomyVersion}:${documentHash}`;
  }

  /**
   * Generate cache key for extraction
   */
  private getExtractionCacheKey(
    documentHash: string,
    provider: string,
    modelId: string,
    promptVersion: string,
    schemaVersion: string,
    extractionVersion: string
  ): string {
    return `extraction:${provider}:${modelId}:${promptVersion}:${schemaVersion}:${extractionVersion}:${documentHash}`;
  }

  /**
   * Compute document hash
   */
  static computeDocumentHash(documentText: string): string {
    return createHash('sha256').update(documentText).digest('hex').substring(0, 16);
  }

  /**
   * Get cached classifier result
   */
  getClassifierResult(
    documentHash: string,
    classifierVersion: string,
    taxonomyVersion: string
  ): any | null {
    if (!this.config.enableClassifierCache) return null;

    const key = this.getClassifierCacheKey(documentHash, classifierVersion, taxonomyVersion);
    const entry = this.classifierCache.get(key);

    if (!entry) {
      this.stats.classifierMisses++;
      return null;
    }

    // Check TTL
    if (Date.now() - entry.createdAt > this.config.ttlMs) {
      this.classifierCache.delete(key);
      this.stats.classifierMisses++;
      this.stats.evictions++;
      return null;
    }

    entry.hits++;
    this.stats.classifierHits++;
    return entry.value;
  }

  /**
   * Set classifier result in cache
   */
  setClassifierResult(
    documentHash: string,
    classifierVersion: string,
    taxonomyVersion: string,
    value: any
  ): void {
    if (!this.config.enableClassifierCache) return;

    const key = this.getClassifierCacheKey(documentHash, classifierVersion, taxonomyVersion);
    
    // Evict if at capacity
    if (this.classifierCache.size >= this.config.maxSize) {
      const firstKey = this.classifierCache.keys().next().value;
      if (firstKey) {
        this.classifierCache.delete(firstKey);
        this.stats.evictions++;
      }
    }

    this.classifierCache.set(key, {
      value,
      createdAt: Date.now(),
      modelVersion: classifierVersion,
      promptVersion: '',
      schemaVersion: taxonomyVersion,
      extractionVersion: '',
      hits: 0,
    });
  }

  /**
   * Get cached extraction result
   */
  getExtractionResult(
    documentHash: string,
    provider: string,
    modelId: string,
    promptVersion: string,
    schemaVersion: string,
    extractionVersion: string
  ): any | null {
    if (!this.config.enableExtractionCache) return null;

    const key = this.getExtractionCacheKey(
      documentHash,
      provider,
      modelId,
      promptVersion,
      schemaVersion,
      extractionVersion
    );
    const entry = this.extractionCache.get(key);

    if (!entry) {
      this.stats.extractionMisses++;
      return null;
    }

    // Check TTL
    if (Date.now() - entry.createdAt > this.config.ttlMs) {
      this.extractionCache.delete(key);
      this.stats.extractionMisses++;
      this.stats.evictions++;
      return null;
    }

    entry.hits++;
    this.stats.extractionHits++;
    return entry.value;
  }

  /**
   * Set extraction result in cache
   */
  setExtractionResult(
    documentHash: string,
    provider: string,
    modelId: string,
    promptVersion: string,
    schemaVersion: string,
    extractionVersion: string,
    value: any
  ): void {
    if (!this.config.enableExtractionCache) return;

    const key = this.getExtractionCacheKey(
      documentHash,
      provider,
      modelId,
      promptVersion,
      schemaVersion,
      extractionVersion
    );

    // Evict if at capacity
    if (this.extractionCache.size >= this.config.maxSize) {
      const firstKey = this.extractionCache.keys().next().value;
      if (firstKey) {
        this.extractionCache.delete(firstKey);
        this.stats.evictions++;
      }
    }

    this.extractionCache.set(key, {
      value,
      createdAt: Date.now(),
      modelVersion: '',
      promptVersion,
      schemaVersion,
      extractionVersion,
      hits: 0,
    });
  }

  /**
   * Clear all caches
   */
  clear(): void {
    this.classifierCache.clear();
    this.extractionCache.clear();
    this.stats = {
      classifierHits: 0,
      classifierMisses: 0,
      extractionHits: 0,
      extractionMisses: 0,
      evictions: 0,
    };
  }

  /**
   * Get cache statistics
   */
  getStats() {
    const classifierTotal = this.stats.classifierHits + this.stats.classifierMisses;
    const extractionTotal = this.stats.extractionHits + this.stats.extractionMisses;

    return {
      classifier: {
        hits: this.stats.classifierHits,
        misses: this.stats.classifierMisses,
        hitRate: classifierTotal > 0 ? this.stats.classifierHits / classifierTotal : 0,
        size: this.classifierCache.size,
      },
      extraction: {
        hits: this.stats.extractionHits,
        misses: this.stats.extractionMisses,
        hitRate: extractionTotal > 0 ? this.stats.extractionHits / extractionTotal : 0,
        size: this.extractionCache.size,
      },
      evictions: this.stats.evictions,
    };
  }

  /**
   * Clear expired entries
   */
  pruneExpired(): number {
    let evicted = 0;
    const now = Date.now();

    for (const [key, entry] of this.classifierCache.entries()) {
      if (now - entry.createdAt > this.config.ttlMs) {
        this.classifierCache.delete(key);
        evicted++;
      }
    }

    for (const [key, entry] of this.extractionCache.entries()) {
      if (now - entry.createdAt > this.config.ttlMs) {
        this.extractionCache.delete(key);
        evicted++;
      }
    }

    this.stats.evictions += evicted;
    return evicted;
  }
}

export const aiResponseCache = new AIResponseCache();