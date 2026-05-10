// ============================================================================
// Next.js Middleware — Authentication + RBAC + Multi-tenant
// Architecture: "JWTs are short-lived (15min) ... stateless verification at edge"
// "Permission check happens in middleware before reaching service layer"
// ============================================================================

import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";
import type { PermissionString } from "@/lib/permissions";

// Route permission map — defines what permissions are needed for each path
const ROUTE_PERMISSIONS: Record<string, PermissionString[]> = {
  "/invoices": ["invoices:read"],
  "/invoices/new": ["invoices:create"],
  "/invoices/approve": ["invoices:approve"],
  "/invoices/post": ["invoices:post"],
  "/invoices/void": ["invoices:void"],
  "/invoices/cancel": ["invoices:cancel"],
  "/payments": ["payments:read"],
  "/payments/new": ["payments:create"],
  "/payments/refund": ["payments:refund"],
  "/customers": ["customers:read"],
  "/customers/new": ["customers:create"],
  "/credit-notes": ["credit_notes:read"],
  "/credit-notes/new": ["credit_notes:create"],
  "/accounting/journal": ["journal_entries:read"],
  "/accounting/journal/new": ["journal_entries:create"],
  "/accounting/chart-of-accounts": ["chart_of_accounts:read"],
  "/accounting/fiscal-periods": ["fiscal_periods:read"],
  "/accounting/fiscal-periods/close": ["fiscal_periods:close"],
  "/reports": ["reports:view"],
  "/reports/export": ["reports:export"],
  "/admin/users": ["users:read"],
  "/admin/roles": ["roles:read"],
  "/audit": ["audit:view"],
  "/settings": ["settings:read"],
};

// Public routes that don't require authentication
const PUBLIC_ROUTES = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/api/auth",
  "/_next/static",
  "/_next/image",
  "/favicon.ico",
];

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + "/")
  );
}

function getRequiredPermissions(pathname: string): PermissionString[] {
  // Exact match
  if (ROUTE_PERMISSIONS[pathname]) {
    return ROUTE_PERMISSIONS[pathname];
  }

  // Check parent paths e.g., /invoices/123 → /invoices
  const parts = pathname.split("/");
  for (let i = parts.length - 1; i > 0; i--) {
    const parentPath = parts.slice(0, i).join("/");
    if (ROUTE_PERMISSIONS[parentPath]) {
      return ROUTE_PERMISSIONS[parentPath];
    }
  }

  return [];
}

export default withAuth(
  function middleware(req) {
    const { pathname } = req.nextUrl;

    // Skip public routes
    if (isPublicRoute(pathname)) {
      return NextResponse.next();
    }

    const token = req.nextauth.token;
    if (!token) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Check route-level permissions
    const requiredPermissions = getRequiredPermissions(pathname);
    if (requiredPermissions.length > 0) {
      const userPermissions: string[] = (token.permissions as string[]) || [];
      const hasAccess = requiredPermissions.some((perm) =>
        userPermissions.includes(perm)
      );

      if (!hasAccess) {
        // User authenticated but lacks permission for this route
        if (pathname.startsWith("/api/")) {
          return NextResponse.json(
            { error: "Forbidden", code: "FORBIDDEN" },
            { status: 403 }
          );
        }
        return NextResponse.redirect(new URL("/login?error=forbidden", req.url));
      }
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token, req }) => {
        const { pathname } = req.nextUrl;
        if (isPublicRoute(pathname)) return true;
        return !!token;
      },
    },
  }
);

export const config = {
  matcher: [
    // Match all routes except static files and Next.js internals
    "/((?!_next/static|_next/image|favicon.ico|api/webhooks).*)",
  ],
};
