// ============================================================================
// Role Hierarchy & Definitions
// ============================================================================

export const ROLES = {
  SYSTEM_ADMIN: {
    name: "System Admin",
    hierarchyLevel: 100,
    description: "Full cross-tenant access — system configuration and all organizations",
  },
  ORG_ADMIN: {
    name: "Organization Admin",
    hierarchyLevel: 80,
    description: "Full access within the organization — manage users, roles, all financial data",
  },
  FINANCE_MANAGER: {
    name: "Finance Manager",
    hierarchyLevel: 60,
    description: "Manage financial operations — approve payments, review reports, close periods",
  },
  ACCOUNTANT: {
    name: "Accountant",
    hierarchyLevel: 50,
    description: "Create journal entries, perform reconciliation, manage chart of accounts",
  },
  AUDITOR: {
    name: "Auditor",
    hierarchyLevel: 45,
    description: "Read-only access to all financial data with audit trail visibility",
  },
  AR_CLERK: {
    name: "AR Clerk",
    hierarchyLevel: 40,
    description: "Manage invoices, record payments, handle customer accounts receivable",
  },
  AP_CLERK: {
    name: "AP Clerk",
    hierarchyLevel: 30,
    description: "Manage bills, process vendor payments, handle accounts payable",
  },
  READ_ONLY: {
    name: "Read Only",
    hierarchyLevel: 10,
    description: "View financial reports and data — no create, update, or delete access",
  },
} as const;

export type RoleName = keyof typeof ROLES;

export function getRoleLevel(roleName: string): number {
  const role = ROLES[roleName as RoleName];
  return role?.hierarchyLevel ?? 0;
}

export function hasSufficientRole(
  userRoleLevel: number,
  requiredLevel: number
): boolean {
  return userRoleLevel >= requiredLevel;
}

export function canManageRole(
  assignerLevel: number,
  targetLevel: number
): boolean {
  return assignerLevel > targetLevel;
}
