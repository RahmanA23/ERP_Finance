// ============================================================================
// Permission Definitions — Resource:Action pairs
// ============================================================================

export const Resources = {
  INVOICES: "invoices",
  PAYMENTS: "payments",
  CUSTOMERS: "customers",
  CREDIT_NOTES: "credit_notes",
  JOURNAL_ENTRIES: "journal_entries",
  CHART_OF_ACCOUNTS: "chart_of_accounts",
  FISCAL_PERIODS: "fiscal_periods",
  REPORTS: "reports",
  USERS: "users",
  ROLES: "roles",
  AUDIT: "audit",
  SETTINGS: "settings",
  APPROVALS: "approvals",
} as const;

export const Actions = {
  CREATE: "create",
  READ: "read",
  UPDATE: "update",
  DELETE: "delete",
  APPROVE: "approve",
  REJECT: "reject",
  EXPORT: "export",
  REVERSE: "reverse",
  REFUND: "refund",
  CLOSE: "close",
  VIEW: "view",
} as const;

export type ResourceKey = (typeof Resources)[keyof typeof Resources];
export type ActionKey = (typeof Actions)[keyof typeof Actions];
export type PermissionString = `${ResourceKey}:${ActionKey}`;

export const ALL_PERMISSIONS: PermissionString[] = [
  // Invoices
  "invoices:create", "invoices:read", "invoices:update", "invoices:delete",
  "invoices:approve", "invoices:post", "invoices:void", "invoices:cancel",
  "invoices:export",
  // Payments
  "payments:create", "payments:read", "payments:update", "payments:delete",
  "payments:approve", "payments:refund", "payments:export",
  // Customers
  "customers:create", "customers:read", "customers:update", "customers:delete",
  "customers:export",
  // Credit Notes
  "credit_notes:create", "credit_notes:read", "credit_notes:update",
  "credit_notes:delete", "credit_notes:approve",
  // Journal Entries
  "journal_entries:create", "journal_entries:read", "journal_entries:update",
  "journal_entries:delete", "journal_entries:approve", "journal_entries:reverse",
  // Chart of Accounts
  "chart_of_accounts:create", "chart_of_accounts:read",
  "chart_of_accounts:update", "chart_of_accounts:delete",
  // Fiscal Periods
  "fiscal_periods:create", "fiscal_periods:read", "fiscal_periods:update",
  "fiscal_periods:close", "fiscal_periods:delete",
  // Reports
  "reports:view", "reports:export",
  // Users
  "users:create", "users:read", "users:update", "users:delete",
  // Roles
  "roles:create", "roles:read", "roles:update", "roles:delete",
  // Audit
  "audit:view", "audit:export",
  // Settings
  "settings:read", "settings:update",
  // Approvals
  "approvals:view", "approvals:approve", "approvals:reject",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export function parsePermission(perm: string): { resource: string; action: string } | null {
  const parts = perm.split(":");
  if (parts.length !== 2) return null;
  return { resource: parts[0], action: parts[1] };
}

export function hasPermission(
  userPermissions: string[],
  required: PermissionString
): boolean {
  if (userPermissions.includes("*:*")) return true;
  const parsed = parsePermission(required);
  if (!parsed) return false;
  if (userPermissions.includes(`${parsed.resource}:*`)) return true;
  return userPermissions.includes(required);
}

export function hasAllPermissions(
  userPermissions: string[],
  required: PermissionString[]
): boolean {
  return required.every((p) => hasPermission(userPermissions, p));
}

export function hasAnyPermission(
  userPermissions: string[],
  required: PermissionString[]
): boolean {
  return required.some((p) => hasPermission(userPermissions, p));
}
