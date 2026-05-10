// ============================================================================
// Correlation ID — Trace requests across the system
// Uses AsyncLocalStorage for per-request context isolation
// ============================================================================

import { AsyncLocalStorage } from "async_hooks";
import crypto from "crypto";

export interface RequestContext {
  correlationId: string;
  userId?: string;
  organizationId?: string;
  ipAddress?: string;
}

export const asyncLocalStorage = new AsyncLocalStorage<RequestContext>();

export function generateCorrelationId(): string {
  return crypto.randomUUID();
}

export function getCorrelationId(): string {
  const store = asyncLocalStorage.getStore();
  return store?.correlationId ?? generateCorrelationId();
}

export function getRequestContext(): RequestContext {
  return (
    asyncLocalStorage.getStore() ?? {
      correlationId: generateCorrelationId(),
    }
  );
}

export function setRequestContextValue(key: keyof RequestContext, value: string): void {
  const store = asyncLocalStorage.getStore();
  if (store) {
    (store as Record<string, unknown>)[key] = value;
  }
}
