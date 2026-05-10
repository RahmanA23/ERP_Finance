// ============================================================================
// Idempotency — Prevents duplicate processing of financial operations
// Architecture: "Duplicate payment prevention" via idempotency keys
// ============================================================================

import { cacheService } from "@/lib/cache/cache-service";
import { cacheKeys, cacheTTL } from "@/lib/cache/cache-keys";
import { logger } from "@/lib/logger/logger";
import crypto from "crypto";

const processedStore = new Map<string, { result: unknown; expiresAt: number }>();

function getStoreKey(cacheKey: string): string {
  return `idempotency:${cacheKey}`;
}

export class IdempotencyService {
  /**
   * Check if an idempotency key has already been processed.
   * Returns the cached result if found, or null if not processed.
   */
  async getProcessed<T>(key: string): Promise<T | null> {
    // Try Redis first
    const cached = await cacheService.get<T>(cacheKeys.idempotency(key));
    if (cached !== null) return cached;

    // Fallback to in-memory store
    const storeKey = getStoreKey(key);
    const entry = processedStore.get(storeKey);
    if (entry && entry.expiresAt > Date.now()) {
      return entry.result as T;
    }
    if (entry) {
      processedStore.delete(storeKey);
    }

    return null;
  }

  /**
   * Mark an idempotency key as processed with the given result.
   */
  async markProcessed<T>(key: string, result: T): Promise<void> {
    const ttl = 24 * 60 * 60; // 24 hours

    // Store in Redis
    await cacheService.set(cacheKeys.idempotency(key), result, ttl);

    // Fallback in-memory
    processedStore.set(getStoreKey(key), {
      result,
      expiresAt: Date.now() + ttl * 1000,
    });
  }

  /**
   * Generate an idempotency key for an operation.
   */
  generateKey(prefix: string, ...parts: string[]): string {
    const hash = crypto
      .createHash("sha256")
      .update(parts.join(":"))
      .digest("hex")
      .substring(0, 16);
    return `${prefix}:${hash}`;
  }

  /**
   * Create a deterministic idempotency key for payment operations
   * to prevent duplicate payments.
   */
  generatePaymentKey(
    customerId: string,
    amount: number,
    reference: string,
    date: string
  ): string {
    return this.generateKey("payment", customerId, String(amount), reference, date);
  }
}

export const idempotencyService = new IdempotencyService();
