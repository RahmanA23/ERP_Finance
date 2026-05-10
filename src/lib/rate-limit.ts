// ============================================================================
// Rate Limiting — In-Memory (development) / Redis (production)
// Architecture doc: "Redis tracks sliding window counters"
// ============================================================================

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 5;
const MAX_GENERAL_ATTEMPTS = 100;

function getKey(identifier: string, action: string): string {
  return `${action}:${identifier}`;
}

function getEntry(key: string): RateLimitEntry {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now > entry.resetAt) {
    const newEntry: RateLimitEntry = {
      count: 0,
      resetAt: now + WINDOW_MS,
    };
    store.set(key, newEntry);
    return newEntry;
  }

  return entry;
}

export function checkRateLimit(
  identifier: string,
  action: "login" | "general" = "general"
): { allowed: boolean; remaining: number; resetAt: number } {
  const key = getKey(identifier, action);
  const maxAttempts =
    action === "login" ? MAX_LOGIN_ATTEMPTS : MAX_GENERAL_ATTEMPTS;
  const entry = getEntry(key);

  const remaining = Math.max(0, maxAttempts - entry.count);

  return {
    allowed: entry.count < maxAttempts,
    remaining,
    resetAt: entry.resetAt,
  };
}

export function incrementRateLimit(
  identifier: string,
  action: "login" | "general" = "general"
): void {
  const key = getKey(identifier, action);
  const entry = getEntry(key);
  entry.count++;
}

export function resetRateLimit(
  identifier: string,
  action: "login" | "general" = "general"
): void {
  const key = getKey(identifier, action);
  store.delete(key);
}

// Cleanup stale entries every 5 minutes
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      if (now > entry.resetAt) {
        store.delete(key);
      }
    }
  }, 5 * 60 * 1000);
}
