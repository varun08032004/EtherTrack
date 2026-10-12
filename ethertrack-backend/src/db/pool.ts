// Re-export pool from root db folder for src/ imports
import * as poolModule from '../../db/pool.js';
export const { safeQuery, withTransaction, pool, readPool, healthCheck, shutdown } = poolModule;