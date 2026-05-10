// ============================================================================
// NextAuth.js v4 Configuration — JWT Strategy + RBAC
// Architecture: "JWTs are short-lived (15min), signed with RS256"
// "Refresh tokens are stored server-side and rotated on every use"
// ============================================================================

import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "@/server/db/prisma";
import { verifyPassword } from "@/lib/password";
import { checkRateLimit, incrementRateLimit, resetRateLimit } from "@/lib/rate-limit";
import type { PermissionString } from "@/lib/permissions";

async function resolveUserPermissions(userId: string): Promise<{
  roleIds: string[];
  roleNames: string[];
  permissionStrings: PermissionString[];
  hierarchyLevel: number;
}> {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: {
      role: {
        include: {
          rolePermissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  });

  const roleIds = userRoles.map((ur) => ur.role.id);
  const roleNames = userRoles.map((ur) => ur.role.name);
  const hierarchyLevel = Math.max(
    ...userRoles.map((ur) => ur.role.hierarchyLevel),
    0
  );

  const permissionSet = new Set<string>();
  for (const ur of userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permissionSet.add(`${rp.permission.resource}:${rp.permission.action}`);
    }
  }

  return {
    roleIds,
    roleNames,
    permissionStrings: Array.from(permissionSet) as PermissionString[],
    hierarchyLevel,
  };
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, _req) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = credentials.email.toLowerCase().trim();

        const rateCheck = checkRateLimit(email, "login");
        if (!rateCheck.allowed) {
          throw new Error("RATE_LIMITED");
        }

        const user = await prisma.user.findUnique({
          where: { email },
          include: {
            organization: true,
          },
        });

        if (!user || !user.passwordHash) {
          incrementRateLimit(email, "login");
          return null;
        }

        if (user.lockedUntil && user.lockedUntil > new Date()) {
          throw new Error("ACCOUNT_LOCKED");
        }

        if (!user.isActive || user.deletedAt) {
          return null;
        }

        if (!user.organization.isActive || user.organization.deletedAt) {
          return null;
        }

        const isValid = await verifyPassword(
          credentials.password,
          user.passwordHash
        );

        if (!isValid) {
          await prisma.user.update({
            where: { id: user.id },
            data: { loginAttempts: { increment: 1 } },
          });

          if (user.loginAttempts >= 4) {
            await prisma.user.update({
              where: { id: user.id },
              data: {
                lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
                loginAttempts: 0,
              },
            });
            throw new Error("ACCOUNT_LOCKED");
          }

          incrementRateLimit(email, "login");
          return null;
        }

        // Success — reset counters
        await prisma.user.update({
          where: { id: user.id },
          data: {
            loginAttempts: 0,
            lastLoginAt: new Date(),
          },
        });
        resetRateLimit(email, "login");

        const { roleNames, permissionStrings, hierarchyLevel } =
          await resolveUserPermissions(user.id);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          organizationId: user.organizationId,
          roles: roleNames,
          permissions: permissionStrings,
          hierarchyLevel,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      // Initial sign-in
      if (user) {
        token.orgId = (user as any).organizationId;
        token.roles = (user as any).roles;
        token.permissions = (user as any).permissions;
        token.hierarchyLevel = (user as any).hierarchyLevel;
      }

      // Session update (e.g., role change)
      if (trigger === "update" && session) {
        const freshPermissions = await resolveUserPermissions(token.sub!);
        token.roles = freshPermissions.roleNames;
        token.permissions = freshPermissions.permissionStrings;
        token.hierarchyLevel = freshPermissions.hierarchyLevel;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.sub!;
        session.user.organizationId = token.orgId as string;
        session.user.roles = (token.roles as string[]) || [];
        session.user.permissions = (token.permissions as string[]) || [];
        session.user.hierarchyLevel = (token.hierarchyLevel as number) || 0;
      }
      return session;
    },
  },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days absolute
    updateAge: 15 * 60, // 15 min — refresh JWT on active use
  },
  jwt: {
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET,
};
