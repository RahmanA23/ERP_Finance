// ============================================================================
// Cache Key Conventions — Centralized, namespaced, tenant-aware
// Architecture: "Event-driven invalidation...redis.del('credit_balance:customer-id')"
// ============================================================================

const PREFIX = "fin";

function orgKey(organizationId: string, ...parts: string[]): string {
  return [PREFIX, "org", organizationId, ...parts].join(":");
}

function globalKey(...parts: string[]): string {
  return [PREFIX, ...parts].join(":");
}

export const cacheKeys = {
  // Session
  session: (sessionId: string) => globalKey("session", sessionId),

  // User
  user: (userId: string) => globalKey("user", userId),
  userPermissions: (userId: string) => globalKey("user", userId, "permissions"),

  // Organization
  organization: (orgId: string) => globalKey("org", orgId),
  organizationSettings: (orgId: string) => globalKey("org", orgId, "settings"),

  // Tenant-scoped: Invoices
  invoice: (orgId: string, invoiceId: string) => orgKey(orgId, "invoice", invoiceId),
  invoiceList: (orgId: string) => orgKey(orgId, "invoices"),

  // Tenant-scoped: Customers
  customer: (orgId: string, customerId: string) => orgKey(orgId, "customer", customerId),
  customerList: (orgId: string) => orgKey(orgId, "customers"),
  customerCreditBalance: (orgId: string, customerId: string) =>
    orgKey(orgId, "customer", customerId, "credit"),

  // Tenant-scoped: Payments
  payment: (orgId: string, paymentId: string) => orgKey(orgId, "payment", paymentId),

  // Tenant-scoped: Accounting
  journalEntry: (orgId: string, entryId: string) => orgKey(orgId, "journal", entryId),
  trialBalance: (orgId: string, periodId: string) =>
    orgKey(orgId, "trial-balance", periodId),

  // Tenant-scoped: Reports
  report: (orgId: string, reportId: string) => orgKey(orgId, "report", reportId),
  reportSnapshot: (orgId: string, reportName: string, periodId: string) =>
    orgKey(orgId, "report", reportName, periodId),

  // Reference data (global, rarely changes)
  currencies: () => globalKey("ref", "currencies"),
  exchangeRate: (from: string, to: string, date: string) =>
    globalKey("ref", "fx", from, to, date),
  taxRates: (orgId: string) => orgKey(orgId, "ref", "tax-rates"),

  // Rate limiting
  rateLimit: (identifier: string, action: string) =>
    globalKey("ratelimit", action, identifier),

  // Idempotency
  idempotency: (key: string) => globalKey("idempotency", key),
};

// --- WHAT TO CACHE (and for how long) ---

export const cacheTTL = {
  // Short TTL - dynamic financial data
  SHORT: 60, // 1 minute
  customerCreditBalance: 60,

  // Medium TTL - reference data
  MEDIUM: 300, // 5 minutes
  userPermissions: 300,
  taxRates: 300,

  // Long TTL - static reference data
  LONG: 3600, // 1 hour
  currencies: 3600,
  exchangeRate: 3600,

  // Session
  SESSION: 900, // 15 minutes

  // No expiry (managed by invalidation)
  NEVER: null,
};

// --- WHAT TO NEVER CACHE ---
// - Journal entries / ledger data (always read fresh for accuracy)
// - Trial balances (must always reflect latest postings)
// - Account balances (recalculated from journal lines)
// - Audit logs (must always be fresh)
// - Pending payment allocations (must be real-time)
