// ============================================================================
// Audit Identity Tracking — Sets user context for DB-level audit triggers
// The PostgreSQL audit trigger reads these session variables
// ============================================================================

import { prisma } from "@/server/db/prisma";

export async function setAuditContext(
  userId: string,
  organizationId: string,
  ipAddress?: string
): Promise<void> {
  await prisma.$executeRawUnsafe(
    `SELECT set_config('app.current_user_id', $1, true)`,
    userId
  );
  await prisma.$executeRawUnsafe(
    `SELECT set_config('app.current_org_id', $2, true)`,
    organizationId
  );

  if (ipAddress) {
    await prisma.$executeRawUnsafe(
      `SELECT set_config('app.current_ip_address', $3, true)`,
      ipAddress
    );
  }
}

export async function clearAuditContext(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `SELECT set_config('app.current_user_id', '', true)`
  );
  await prisma.$executeRawUnsafe(
    `SELECT set_config('app.current_org_id', '', true)`
  );
  await prisma.$executeRawUnsafe(
    `SELECT set_config('app.current_ip_address', '', true)`
  );
}
