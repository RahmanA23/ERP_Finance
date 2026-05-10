"use client";

import { ReactNode } from "react";
import { useSession } from "next-auth/react";

/**
 * Renders children only if the user has ALL specified permissions.
 * Falls back to a fallback component or null.
 */
export function ProtectedContent({
  permissions,
  requireAll = true,
  fallback = null,
  children,
}: {
  permissions: string[];
  requireAll?: boolean;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions || [];

  const hasAccess = requireAll
    ? permissions.every((p) => userPermissions.includes(p))
    : permissions.some((p) => userPermissions.includes(p));

  if (!hasAccess) return <>{fallback}</>;
  return <>{children}</>;
}

/**
 * Renders children only if the user has the specified hierarchy level.
 */
export function ProtectedByLevel({
  requiredLevel,
  fallback = null,
  children,
}: {
  requiredLevel: number;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { data: session } = useSession();
  const userLevel = session?.user?.hierarchyLevel || 0;

  if (userLevel < requiredLevel) return <>{fallback}</>;
  return <>{children}</>;
}
