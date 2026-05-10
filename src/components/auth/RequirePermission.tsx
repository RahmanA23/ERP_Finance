"use client";

import { ReactNode } from "react";
import { useSession } from "next-auth/react";
import type { PermissionString } from "@/lib/permissions";
import { parsePermission } from "@/lib/permissions";

interface RequirePermissionProps {
  resource: string;
  action: string;
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Declarative permission check for client components.
 *
 * Usage:
 *   <RequirePermission resource="invoices" action="create">
 *     <button>Create Invoice</button>
 *   </RequirePermission>
 */
export function RequirePermission({
  resource,
  action,
  fallback = null,
  children,
}: RequirePermissionProps) {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions || [];

  const hasAccess =
    userPermissions.includes("*:*") ||
    userPermissions.includes(`${resource}:*`) ||
    userPermissions.includes(`${resource}:${action}`);

  if (!hasAccess) return <>{fallback}</>;
  return <>{children}</>;
}

/**
 * Renders children if user has ANY of the specified permissions.
 */
export function RequireAnyPermission({
  permissions,
  fallback = null,
  children,
}: {
  permissions: PermissionString[];
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions || [];

  const hasAccess = permissions.some((p) => {
    const parsed = parsePermission(p);
    if (!parsed) return false;
    return (
      userPermissions.includes("*:*") ||
      userPermissions.includes(`${parsed.resource}:*`) ||
      userPermissions.includes(p)
    );
  });

  if (!hasAccess) return <>{fallback}</>;
  return <>{children}</>;
}

/**
 * Renders children ONLY if user has ALL specified permissions.
 */
export function RequireAllPermissions({
  permissions,
  fallback = null,
  children,
}: {
  permissions: PermissionString[];
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions || [];

  const hasAccess = permissions.every((p) => {
    const parsed = parsePermission(p);
    if (!parsed) return false;
    return (
      userPermissions.includes("*:*") ||
      userPermissions.includes(`${parsed.resource}:*`) ||
      userPermissions.includes(p)
    );
  });

  if (!hasAccess) return <>{fallback}</>;
  return <>{children}</>;
}
