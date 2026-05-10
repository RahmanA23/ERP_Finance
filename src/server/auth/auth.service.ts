// ============================================================================
// Auth Service — Business logic for authentication and authorization
// ============================================================================

import { AuthRepository } from "./auth.repository";
import {
  hashPassword,
  verifyPassword,
  validatePassword,
} from "@/lib/password";
import { checkRateLimit, incrementRateLimit, resetRateLimit } from "@/lib/rate-limit";
import type { AuthResult, LoginInput, ForgotPasswordInput, ResetPasswordInput } from "@/lib/auth-types";
import type { PermissionString, Permission } from "@/lib/permissions";
import { hasPermission, parsePermission } from "@/lib/permissions";

export class AuthService {
  private repo = new AuthRepository();

  async login(input: LoginInput): Promise<
    AuthResult<{
      id: string;
      email: string;
      name: string | null;
      organizationId: string;
      roles: string[];
      permissions: PermissionString[];
      hierarchyLevel: number;
    }>
  > {
    const email = input.email.toLowerCase().trim();

    const rateCheck = checkRateLimit(email, "login");
    if (!rateCheck.allowed) {
      return {
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many login attempts. Please try again later.",
        },
      };
    }

    const user = await this.repo.findUserByEmail(email);
    if (!user || !user.passwordHash) {
      incrementRateLimit(email, "login");
      return {
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid email or password.",
        },
      };
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return {
        success: false,
        error: {
          code: "ACCOUNT_LOCKED",
          message: "Account is temporarily locked. Please try again later.",
        },
      };
    }

    if (!user.isActive || user.deletedAt) {
      return {
        success: false,
        error: {
          code: "ACCOUNT_DISABLED",
          message: "This account has been disabled.",
        },
      };
    }

    if (!user.organization.isActive || user.organization.deletedAt) {
      return {
        success: false,
        error: {
          code: "ORGANIZATION_DISABLED",
          message: "Your organization account has been disabled.",
        },
      };
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      await this.repo.incrementLoginAttempts(user.id);

      if (user.loginAttempts >= 4) {
        await this.repo.lockUser(user.id);
        return {
          success: false,
          error: {
            code: "ACCOUNT_LOCKED",
            message: "Account is temporarily locked. Please try again later.",
          },
        };
      }

      incrementRateLimit(email, "login");
      return {
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid email or password.",
        },
      };
    }

    await this.repo.updateLastLogin(user.id);
    resetRateLimit(email, "login");

    const permissions = await this.repo.resolveUserPermissions(user.id);

    return {
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        organizationId: user.organizationId,
        roles: permissions.roleNames,
        permissions: permissions.permissionStrings,
        hierarchyLevel: permissions.hierarchyLevel,
      },
    };
  }

  async forgotPassword(
    input: ForgotPasswordInput
  ): Promise<AuthResult<{ message: string }>> {
    const user = await this.repo.findUserByEmail(input.email);
    if (!user) {
      // Return success to prevent email enumeration
      return {
        success: true,
        data: {
          message:
            "If an account with that email exists, a password reset link has been sent.",
        },
      };
    }

    const token = await this.repo.createPasswordResetToken(user.id);

    // TODO: Send email with reset link via notification service
    // await notificationService.sendPasswordResetEmail(user.email, token);

    return {
      success: true,
      data: {
        message:
          "If an account with that email exists, a password reset link has been sent.",
      },
    };
  }

  async resetPassword(
    input: ResetPasswordInput
  ): Promise<AuthResult<{ message: string }>> {
    const tokenRecord = await this.repo.findPasswordResetToken(input.token);
    if (!tokenRecord || tokenRecord.usedAt || tokenRecord.expiresAt < new Date()) {
      return {
        success: false,
        error: {
          code: "INVALID_TOKEN",
          message: "This reset link is invalid or has expired.",
        },
      };
    }

    const validation = validatePassword(input.password);
    if (!validation.isValid) {
      return {
        success: false,
        error: {
          code: "WEAK_PASSWORD",
          message: validation.errors.join(". "),
        },
      };
    }

    const hashed = await hashPassword(input.password);
    await this.repo.updatePassword(tokenRecord.userId, hashed);
    await this.repo.markResetTokenUsed(tokenRecord.id);

    return {
      success: true,
      data: { message: "Password has been reset successfully." },
    };
  }
}

// ============================================================================
// Authorization Guards (Server-side)
// ============================================================================

export class AuthGuard {
  /**
   * Check if user has a specific permission.
   * Use this in Server Actions and Route Handlers.
   */
  static requirePermission(
    userPermissions: string[],
    required: PermissionString
  ): AuthResult {
    if (!hasPermission(userPermissions, required)) {
      return {
        success: false,
        error: {
          code: "FORBIDDEN",
          message: `You do not have permission to perform this action. Required: ${required}`,
        },
      };
    }
    return { success: true };
  }

  /**
   * Check if user has all specified permissions.
   */
  static requireAllPermissions(
    userPermissions: string[],
    required: PermissionString[]
  ): AuthResult {
    for (const perm of required) {
      const result = this.requirePermission(userPermissions, perm);
      if (!result.success) return result;
    }
    return { success: true };
  }

  /**
   * Check if user's hierarchy level is sufficient.
   */
  static requireHierarchyLevel(
    userLevel: number,
    requiredLevel: number
  ): AuthResult {
    if (userLevel < requiredLevel) {
      return {
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "You do not have sufficient authority for this action.",
        },
      };
    }
    return { success: true };
  }

  /**
   * Check if user owns or belongs to the given organization.
   * Prevents cross-tenant access at the application layer.
   */
  static requireOrganization(
    userId: string,
    organizationId: string,
    targetOrgId: string
  ): AuthResult {
    if (organizationId !== targetOrgId) {
      return {
        success: false,
        error: {
          code: "CROSS_TENANT_FORBIDDEN",
          message: "Access denied. Resource belongs to another organization.",
        },
      };
    }
    return { success: true };
  }

  /**
   * Verify user is not deleted or disabled.
   */
  static requireActiveUser(isActive: boolean, deletedAt: Date | null): AuthResult {
    if (!isActive || deletedAt) {
      return {
        success: false,
        error: {
          code: "ACCOUNT_DISABLED",
          message: "This account is no longer active.",
        },
      };
    }
    return { success: true };
  }
}
