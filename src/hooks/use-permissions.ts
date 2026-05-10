"use client";

import { useSession } from "next-auth/react";
import { hasPermission, hasAllPermissions, hasAnyPermission } from "@/lib/permissions";
import type { PermissionString } from "@/lib/permissions";

export function usePermissions() {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions ?? [];
  const hierarchyLevel = session?.user?.hierarchyLevel ?? 0;

  return {
    permissions: userPermissions,
    hierarchyLevel,

    can: (permission: PermissionString) =>
      hasPermission(userPermissions, permission),

    canAll: (permissions: PermissionString[]) =>
      hasAllPermissions(userPermissions, permissions),

    canAny: (permissions: PermissionString[]) =>
      hasAnyPermission(userPermissions, permissions),

    hasLevel: (required: number) => hierarchyLevel >= required,
  };
}
