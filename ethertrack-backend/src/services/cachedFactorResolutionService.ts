import { FactorResolutionService, FactorResolutionInput, FactorResolutionResult } from './factorResolutionService';

/**
 * Cached Factor Resolution Service
 * Wraps FactorResolutionService with an in-memory cache to avoid N+1 database queries
 * for identical resolution keys during batch processing.
 */
export class CachedFactorResolutionService {
  private static cache = new Map<string, FactorResolutionResult>();
  private static cacheHits = 0;
  private static cacheMisses = 0;
  private static maxCacheSize = 1000;
  
  /**
   * Generate a cache key from the resolution input
   */
  private static generateCacheKey(input: FactorResolutionInput): string {
    const keyParts = [
      input.activityType,
      input.geography,
      input.sector || '',
      input.scope.toString(),
      input.calculationDate,
      input.methodologyVersion || '',
      input.unit,
      input.factorCode || '',
      input.factorVersionId || '',
      input.organizationId || ''
    ];
    return keyParts.join('|');
  }
  
  /**
   * Resolve factor with caching
   */
  static async resolveFactor(input: FactorResolutionInput): Promise<FactorResolutionResult> {
    const cacheKey = this.generateCacheKey(input);
    
    // Check cache
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.cacheHits++;
      return cached;
    }
    
    this.cacheMisses++;
    
    // Call the actual resolution service
    const result = await FactorResolutionService.resolveFactor(input);
    
    // Cache the result (even failures to avoid repeated lookups)
    if (this.cache.size >= this.maxCacheSize) {
      // Simple LRU: delete first entry
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }
    this.cache.set(cacheKey, result);
    
    return result;
  }
  
  /**
   * Clear the cache
   */
  static clearCache(): void {
    this.cache.clear();
    this.cacheHits = 0;
    this.cacheMisses = 0;
  }
  
  /**
   * Get cache statistics
   */
  static getStats(): { hits: number; misses: number; size: number; hitRate: number } {
    const total = this.cacheHits + this.cacheMisses;
    return {
      hits: this.cacheHits,
      misses: this.cacheMisses,
      size: this.cache.size,
      hitRate: total > 0 ? this.cacheHits / total : 0
    };
  }
  
  /**
   * Pre-warm cache with common resolution keys
   */
  static async warmCache(commonInputs: FactorResolutionInput[]): Promise<void> {
    for (const input of commonInputs) {
      try {
        await this.resolveFactor(input);
      } catch (e) {
        // Ignore failures during warm-up
      }
    }
  }
}

export default CachedFactorResolutionService;