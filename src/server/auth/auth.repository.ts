// ============================================================================
// Auth Repository — Database access for authentication
// Encapsulates all Prisma interactions for the auth module
// ============================================================================

import { prisma } from "@/server/db/prisma";
import type { PermissionString } from "@/lib/permissions";
import crypto from "crypto";

export class AuthRepository {
  async findUserByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { organization: true },
    });
  }

  async findUserById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      include: { organization: true },
    });
  }

  async updateLastLogin(userId: string) {
    return prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date(), loginAttempts: 0 },
    });
  }

  async incrementLoginAttempts(userId: string) {
    return prisma.user.update({
      where: { id: userId },
      data: { loginAttempts: { increment: 1 } },
    });
  }

  async lockUser(userId: string) {
    return prisma.user.update({
      where: { id: userId },
      data: {
        lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
        loginAttempts: 0,
      },
    });
  }

  async resolveUserPermissions(userId: string) {
    const userRoles = await prisma.userRole.findMany({
      where: { userId },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    const roleIds = userRoles.map((ur) => ur.role.id);
    const roleNames = userRoles.map((ur) => ur.role.name);
    const roleLevels = userRoles.map((ur) => ur.role.hierarchyLevel);
    const hierarchyLevel = roleLevels.length > 0 ? Math.max(...roleLevels) : 0;

    const permissionSet = new Set<string>();
    for (const ur of userRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(`${rp.permission.resource}:${rp.permission.action}`);
      }
    }

    return {
      roleIds,
      roleNames,
      hierarchyLevel,
      permissionStrings: Array.from(permissionSet) as PermissionString[],
    };
  }

  async updatePassword(userId: string, hashedPassword: string) {
    return prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashedPassword },
    });
  }

  async createPasswordResetToken(userId: string): Promise<string> {
    const token = crypto.randomBytes(32).toString("hex");
    await prisma.passwordResetToken.create({
      data: {
        userId,
        token,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
      },
    });
    return token;
  }

  async findPasswordResetToken(token: string) {
    return prisma.passwordResetToken.findUnique({
      where: { token },
    });
  }

  async markResetTokenUsed(tokenId: string) {
    return prisma.passwordResetToken.update({
      where: { id: tokenId },
      data: { usedAt: new Date() },
    });
  }

  async createRefreshToken(userId: string): Promise<{
    token: string;
    family: string;
    expiresAt: Date;
  }> {
    const family = crypto.randomUUID();
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await prisma.refreshToken.create({
      data: { userId, token, family, expiresAt },
    });

    return { token, family, expiresAt };
  }

  async findRefreshToken(token: string) {
    return prisma.refreshToken.findUnique({
      where: { token },
    });
  }

  async revokeRefreshToken(tokenId: string) {
    return prisma.refreshToken.update({
      where: { id: tokenId },
      data: { isRevoked: true },
    });
  }

  async revokeRefreshTokenFamily(family: string) {
    return prisma.refreshToken.updateMany({
      where: { family },
      data: { isRevoked: true },
    });
  }

  async findRolesByOrganization(organizationId: string) {
    return prisma.role.findMany({
      where: { organizationId, deletedAt: null },
      include: {
        rolePermissions: {
          include: { permission: true },
        },
        _count: { select: { userRoles: true } },
      },
      orderBy: { hierarchyLevel: "desc" },
    });
  }

  async assignRoleToUser(userId: string, roleId: string) {
    return prisma.userRole.create({
      data: { userId, roleId },
    });
  }

  async removeRoleFromUser(userId: string, roleId: string) {
    return prisma.userRole.deleteMany({
      where: { userId, roleId },
    });
  }

  async findPermissions() {
    return prisma.permission.findMany({
      orderBy: [{ resource: "asc" }, { action: "asc" }],
    });
  }
}
