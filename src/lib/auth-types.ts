// ============================================================================
// Auth & RBAC Type Definitions
// ============================================================================

import type { PermissionString } from "./permissions";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  organizationId: string;
  roles: string[];
  permissions: PermissionString[];
  hierarchyLevel: number;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  organizationId: string;
  roles: { id: string; name: string; hierarchyLevel: number }[];
  permissions: PermissionString[];
  hierarchyLevel: number;
}

export interface AuthResult<T = void> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  organizationId: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
}

export interface RefreshTokenPayload {
  userId: string;
  tokenId: string;
  family: string;
}
