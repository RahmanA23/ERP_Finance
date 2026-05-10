// ============================================================================
// Health Check — System monitoring endpoints
// Architecture: "health check architecture, metrics strategy"
// ============================================================================

import { prisma } from "@/server/db/prisma";
import { cacheService } from "@/lib/cache/cache-service";
import { logger } from "@/lib/logger/logger";

export interface HealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  uptime: number;
  checks: {
    database: ComponentHealth;
    cache: ComponentHealth;
    queue: ComponentHealth;
  };
}

export interface ComponentHealth {
  status: "healthy" | "degraded" | "unhealthy";
  latencyMs?: number;
  error?: string;
}

async function checkDatabase(): Promise<ComponentHealth> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "healthy", latencyMs: Date.now() - start };
  } catch (error) {
    logger.error("Database health check failed", error as Error);
    return {
      status: "unhealthy",
      error: (error as Error).message,
    };
  }
}

async function checkCache(): Promise<ComponentHealth> {
  const start = Date.now();
  try {
    await cacheService.get("health:ping");
    return { status: "healthy", latencyMs: Date.now() - start };
  } catch {
    // Cache is optional
    return { status: "degraded", latencyMs: Date.now() - start, error: "Cache unavailable" };
  }
}

async function checkQueue(): Promise<ComponentHealth> {
  // Queue check is passive — report degraded if not connected
  // In production, check RabbitMQ management API
  return { status: "degraded", error: "Queue health check not implemented" };
}

let startTime = Date.now();

export async function getHealthStatus(): Promise<HealthStatus> {
  const [database, cache, queue] = await Promise.all([
    checkDatabase(),
    checkCache(),
    checkQueue(),
  ]);

  const allHealthy = [database, cache, queue].every((c) => c.status === "healthy");
  const anyUnhealthy = [database, cache, queue].some((c) => c.status === "unhealthy");

  return {
    status: anyUnhealthy ? "unhealthy" : allHealthy ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    uptime: Math.floor((Date.now() - startTime) / 1000),
    checks: { database, cache, queue },
  };
}

export function resetHealthStartTime(): void {
  startTime = Date.now();
}
