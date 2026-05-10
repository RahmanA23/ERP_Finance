// ============================================================================
// Cache Service — Redis-based caching
// Architecture: "Event-driven invalidation ... redis.del('credit_balance:customer-id')"
// ============================================================================

import { config } from "@/config";
import { logger } from "@/lib/logger/logger";

type RedisClient = any;

export class CacheService {
  private client: RedisClient | null = null;
  private isConnected = false;
  private static instance: CacheService;

  static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }

  async connect(): Promise<void> {
    if (!config.redis.enabled) {
      logger.info("Redis is disabled. Cache will use in-memory fallback.");
      return;
    }

    try {
      const Redis = await import("ioredis");
      this.client = new Redis.default(config.redis.url, {
        keyPrefix: config.redis.keyPrefix,
        lazyConnect: true,
        retryStrategy: (times: number) => {
          if (times > 10) return null;
          return Math.min(times * 100, 3000);
        },
      });

      this.client.on("connect", () => {
        this.isConnected = true;
        logger.info("Connected to Redis");
      });

      this.client.on("error", (err: Error) => {
        logger.error("Redis error", err);
      });

      this.client.on("close", () => {
        this.isConnected = false;
      });

      await this.client.connect();
    } catch (error) {
      logger.error("Failed to connect to Redis", error as Error);
      this.isConnected = false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.isConnected || !this.client) {
      return null;
    }

    try {
      const value = await this.client.get(key);
      if (!value) return null;
      return JSON.parse(value) as T;
    } catch (error) {
      logger.error("Cache get failed", error as Error, { key });
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    if (!this.isConnected || !this.client) return;

    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds) {
        await this.client.setex(key, ttlSeconds, serialized);
      } else {
        await this.client.set(key, serialized);
      }
    } catch (error) {
      logger.error("Cache set failed", error as Error, { key });
    }
  }

  async del(key: string): Promise<void> {
    if (!this.isConnected || !this.client) return;

    try {
      await this.client.del(key);
    } catch (error) {
      logger.error("Cache del failed", error as Error, { key });
    }
  }

  async delPattern(pattern: string): Promise<void> {
    if (!this.isConnected || !this.client) return;

    try {
      const keys = await this.client.keys(pattern);
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } catch (error) {
      logger.error("Cache delPattern failed", error as Error, { pattern });
    }
  }

  async exists(key: string): Promise<boolean> {
    if (!this.isConnected || !this.client) return false;

    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch {
      return false;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.client?.quit();
    } catch {
      // ignore
    }
    this.isConnected = false;
  }
}

export const cacheService = CacheService.getInstance();
