// ============================================================================
// Database Seed — Roles, Permissions, and System Admin
// ============================================================================
// Run with: npx tsx prisma/seed.ts
// ============================================================================

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const SYSTEM_ORG_SLUG = "system";
const SYSTEM_ORG_NAME = "System";

const PERMISSIONS = [
  // Invoices
  { resource: "invoices", action: "create" },
  { resource: "invoices", action: "read" },
  { resource: "invoices", action: "update" },
  { resource: "invoices", action: "delete" },
  { resource: "invoices", action: "approve" },
  { resource: "invoices", action: "post" },
  { resource: "invoices", action: "void" },
  { resource: "invoices", action: "cancel" },
  { resource: "invoices", action: "export" },
  // Payments
  { resource: "payments", action: "create" },
  { resource: "payments", action: "read" },
  { resource: "payments", action: "update" },
  { resource: "payments", action: "delete" },
  { resource: "payments", action: "approve" },
  { resource: "payments", action: "refund" },
  { resource: "payments", action: "export" },
  // Customers
  { resource: "customers", action: "create" },
  { resource: "customers", action: "read" },
  { resource: "customers", action: "update" },
  { resource: "customers", action: "delete" },
  { resource: "customers", action: "export" },
  // Credit Notes
  { resource: "credit_notes", action: "create" },
  { resource: "credit_notes", action: "read" },
  { resource: "credit_notes", action: "update" },
  { resource: "credit_notes", action: "delete" },
  { resource: "credit_notes", action: "approve" },
  // Journal Entries
  { resource: "journal_entries", action: "create" },
  { resource: "journal_entries", action: "read" },
  { resource: "journal_entries", action: "update" },
  { resource: "journal_entries", action: "delete" },
  { resource: "journal_entries", action: "approve" },
  { resource: "journal_entries", action: "reverse" },
  // Chart of Accounts
  { resource: "chart_of_accounts", action: "create" },
  { resource: "chart_of_accounts", action: "read" },
  { resource: "chart_of_accounts", action: "update" },
  { resource: "chart_of_accounts", action: "delete" },
  // Fiscal Periods
  { resource: "fiscal_periods", action: "create" },
  { resource: "fiscal_periods", action: "read" },
  { resource: "fiscal_periods", action: "update" },
  { resource: "fiscal_periods", action: "close" },
  { resource: "fiscal_periods", action: "delete" },
  // Reports
  { resource: "reports", action: "view" },
  { resource: "reports", action: "export" },
  // Users
  { resource: "users", action: "create" },
  { resource: "users", action: "read" },
  { resource: "users", action: "update" },
  { resource: "users", action: "delete" },
  // Roles
  { resource: "roles", action: "create" },
  { resource: "roles", action: "read" },
  { resource: "roles", action: "update" },
  { resource: "roles", action: "delete" },
  // Audit
  { resource: "audit", action: "view" },
  { resource: "audit", action: "export" },
  // Settings
  { resource: "settings", action: "read" },
  { resource: "settings", action: "update" },
  // Approvals
  { resource: "approvals", action: "view" },
  { resource: "approvals", action: "approve" },
  { resource: "approvals", action: "reject" },
];

interface RoleDef {
  name: string;
  type: "SYSTEM_ADMIN" | "ORG_ADMIN" | "FINANCE_MANAGER" | "ACCOUNTANT" | "AUDITOR" | "AR_CLERK" | "AP_CLERK" | "READ_ONLY";
  hierarchyLevel: number;
  description: string;
}

const SYSTEM_ROLES: RoleDef[] = [
  {
    name: "System Admin",
    type: "SYSTEM_ADMIN",
    hierarchyLevel: 100,
    description: "Full cross-tenant access — system configuration and all organizations",
  },
  {
    name: "Organization Admin",
    type: "ORG_ADMIN",
    hierarchyLevel: 80,
    description: "Full access within the organization",
  },
  {
    name: "Finance Manager",
    type: "FINANCE_MANAGER",
    hierarchyLevel: 60,
    description: "Manage financial operations, approve payments, review reports, close periods",
  },
  {
    name: "Accountant",
    type: "ACCOUNTANT",
    hierarchyLevel: 50,
    description: "Create journal entries, perform reconciliation, manage chart of accounts",
  },
  {
    name: "Auditor",
    type: "AUDITOR",
    hierarchyLevel: 45,
    description: "Read-only access with audit trail visibility",
  },
  {
    name: "AR Clerk",
    type: "AR_CLERK",
    hierarchyLevel: 40,
    description: "Manage invoices, record payments, handle accounts receivable",
  },
  {
    name: "AP Clerk",
    type: "AP_CLERK",
    hierarchyLevel: 30,
    description: "Manage bills, process vendor payments, handle accounts payable",
  },
  {
    name: "Read Only",
    type: "READ_ONLY",
    hierarchyLevel: 10,
    description: "View financial reports and data only",
  },
];

// Permission sets per role
const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  SYSTEM_ADMIN: PERMISSIONS.map((p) => `${p.resource}:${p.action}`),
  ORG_ADMIN: PERMISSIONS.map((p) => `${p.resource}:${p.action}`),
  FINANCE_MANAGER: [
    // Full access to financial operations
    "invoices:create", "invoices:read", "invoices:update", "invoices:approve", "invoices:post", "invoices:void", "invoices:cancel", "invoices:export",
    "payments:create", "payments:read", "payments:update", "payments:approve", "payments:refund", "payments:export",
    "customers:create", "customers:read", "customers:update", "customers:export",
    "credit_notes:create", "credit_notes:read", "credit_notes:update", "credit_notes:approve",
    "journal_entries:create", "journal_entries:read", "journal_entries:update", "journal_entries:approve", "journal_entries:reverse",
    "chart_of_accounts:create", "chart_of_accounts:read", "chart_of_accounts:update",
    "fiscal_periods:read", "fiscal_periods:close",
    "reports:view", "reports:export",
    "users:read",
    "roles:read",
    "audit:view", "audit:export",
    "settings:read", "settings:update",
    "approvals:view", "approvals:approve", "approvals:reject",
  ],
  ACCOUNTANT: [
    "invoices:read",
    "payments:read",
    "customers:read",
    "journal_entries:create", "journal_entries:read", "journal_entries:update",
    "chart_of_accounts:create", "chart_of_accounts:read", "chart_of_accounts:update",
    "fiscal_periods:read",
    "reports:view", "reports:export",
    "audit:view",
  ],
  AUDITOR: [
    "invoices:read", "invoices:export",
    "payments:read", "payments:export",
    "customers:read", "customers:export",
    "credit_notes:read",
    "journal_entries:read",
    "chart_of_accounts:read",
    "fiscal_periods:read",
    "reports:view", "reports:export",
    "users:read",
    "roles:read",
    "audit:view", "audit:export",
    "settings:read",
    "approvals:view",
  ],
  AR_CLERK: [
    "invoices:create", "invoices:read", "invoices:update", "invoices:post", "invoices:void", "invoices:cancel",
    "payments:create", "payments:read", "payments:update",
    "customers:create", "customers:read", "customers:update",
    "credit_notes:create", "credit_notes:read", "credit_notes:update",
    "journal_entries:read",
    "reports:view",
  ],
  AP_CLERK: [
    "invoices:read", "invoices:update",
    "payments:create", "payments:read",
    "customers:read",
    "journal_entries:read",
    "reports:view",
  ],
  READ_ONLY: [
    "invoices:read",
    "payments:read",
    "customers:read",
    "credit_notes:read",
    "journal_entries:read",
    "chart_of_accounts:read",
    "fiscal_periods:read",
    "reports:view",
  ],
};

async function seed() {
  console.log("Seeding database...");

  // 1. Create or find System Organization
  let systemOrg = await prisma.organization.findUnique({
    where: { slug: SYSTEM_ORG_SLUG },
  });

  if (!systemOrg) {
    systemOrg = await prisma.organization.create({
      data: {
        name: SYSTEM_ORG_NAME,
        slug: SYSTEM_ORG_SLUG,
        email: "admin@finance-erp.com",
        isActive: true,
      },
    });
    console.log(`Created system organization: ${systemOrg.id}`);
  }

  // 2. Create Permissions
  const permissionMap = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const key = `${perm.resource}:${perm.action}`;
    const existing = await prisma.permission.findUnique({
      where: { resource_action: { resource: perm.resource, action: perm.action } },
    });

    if (existing) {
      permissionMap.set(key, existing.id);
    } else {
      const created = await prisma.permission.create({
        data: { resource: perm.resource, action: perm.action },
      });
      permissionMap.set(key, created.id);
      console.log(`  Created permission: ${key}`);
    }
  }

  // 3. Create System Roles with Permissions
  for (const roleDef of SYSTEM_ROLES) {
    const existingRole = await prisma.role.findFirst({
      where: {
        organizationId: systemOrg!.id,
        name: roleDef.name,
      },
    });

    let role;
    if (existingRole) {
      role = existingRole;
    } else {
      role = await prisma.role.create({
        data: {
          organizationId: systemOrg!.id,
          name: roleDef.name,
          description: roleDef.description,
          hierarchyLevel: roleDef.hierarchyLevel,
          isSystemRole: true,
        },
      });
      console.log(`Created role: ${roleDef.name}`);
    }

    // Assign permissions
    const allowedPermissions = ROLE_PERMISSION_MAP[roleDef.type] || [];
    for (const permKey of allowedPermissions) {
      const permissionId = permissionMap.get(permKey);
      if (!permissionId) {
        console.warn(`  Warning: Permission ${permKey} not found`);
        continue;
      }

      const exists = await prisma.rolePermission.findUnique({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId },
        },
      });

      if (!exists) {
        await prisma.rolePermission.create({
          data: { roleId: role.id, permissionId },
        });
      }
    }

    console.log(`  Assigned ${allowedPermissions.length} permissions to ${roleDef.name}`);
  }

  // 4. Create System Admin User
  const adminEmail = "admin@finance-erp.com";
  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash("Admin@123", 12);
    const admin = await prisma.user.create({
      data: {
        organizationId: systemOrg!.id,
        email: adminEmail,
        name: "System Admin",
        passwordHash,
        isActive: true,
      },
    });

    // Assign System Admin role
    const systemAdminRole = await prisma.role.findFirst({
      where: {
        organizationId: systemOrg!.id,
        name: "System Admin",
      },
    });

    if (systemAdminRole) {
      await prisma.userRole.create({
        data: { userId: admin.id, roleId: systemAdminRole.id },
      });
    }

    console.log(`Created system admin user: ${adminEmail}`);
    console.log(`Default password: Admin@123`);
  }

  console.log("Seed complete.");
}

seed()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
