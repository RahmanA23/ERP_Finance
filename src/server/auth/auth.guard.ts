// ============================================================================
// Authorization Guard — Server-side decorator/helper pattern
// Use these in Server Actions and Route Handlers to check authorization
// ============================================================================

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { PermissionString, Permission } from "@/lib/permissions";
import { hasPermission } from "@/lib/permissions";
import type { AuthResult } from "@/lib/auth-types";

/**
 * Get the authenticated session with full RBAC claims.
 * Must be called in Server Components, Server Actions, or Route Handlers.
 */
export async function getAuthSession() {
  const session = await getServerSession(authOptions);
  return session;
}

/**
 * Require authentication. Returns the session or throws.
 */
export async function requireAuth() {
  const session = await getAuthSession();
  if (!session?.user) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

/**
 * Require a specific permission.
 * Throws if the user lacks the permission.
 */
export async function requirePermission(permission: PermissionString) {
  const session = await requireAuth();
  if (!hasPermission(session.user.permissions, permission)) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

/**
 * Require all specified permissions.
 */
export async function requireAllPermissions(permissions: PermissionString[]) {
  const session = await requireAuth();
  for (const perm of permissions) {
    if (!hasPermission(session.user.permissions, perm)) {
      throw new Error("FORBIDDEN");
    }
  }
  return session;
}

/**
 * Require any of the specified permissions.
 */
export async function requireAnyPermission(permissions: PermissionString[]) {
  const session = await requireAuth();
  const hasAny = permissions.some((perm) =>
    hasPermission(session.user.permissions, perm)
  );
  if (!hasAny) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

/**
 * Require a minimum hierarchy level.
 */
export async function requireHierarchyLevel(minLevel: number) {
  const session = await requireAuth();
  if (session.user.hierarchyLevel < minLevel) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

/**
 * Safe permission check — returns boolean, doesn't throw.
 * Use in Server Components for conditional rendering.
 */
export async function checkPermission(
  permission: PermissionString
): Promise<boolean> {
  const session = await getAuthSession();
  if (!session?.user) return false;
  return hasPermission(session.user.permissions, permission);
}
