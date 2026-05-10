// ============================================================================
// NextAuth.js Type Augmentation
// Extends the built-in session types with RBAC + multi-tenant claims
// ============================================================================

import { DefaultSession, DefaultUser, DefaultJWT } from "next-auth";
import { PermissionString } from "@/lib/permissions";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      organizationId: string;
      roles: string[];
      permissions: PermissionString[];
      hierarchyLevel: number;
    } & DefaultSession["user"];
  }

  interface User extends DefaultUser {
    organizationId: string;
    roles: string[];
    permissions: PermissionString[];
    hierarchyLevel: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    orgId: string;
    roles: string[];
    permissions: PermissionString[];
    hierarchyLevel: number;
  }
}
