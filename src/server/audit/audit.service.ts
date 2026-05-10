// ============================================================================
// Audit Service — Reusable audit logging for all domain operations
// Architecture: "Before/after tracking strategy", "audit event structure"
// ============================================================================

import { prisma } from "@/server/db/prisma";
import { logger } from "@/lib/logger/logger";
import { getCorrelationId, getRequestContext } from "@/lib/logger/correlation";
import { AuditAction } from "@prisma/client";

export interface AuditEntry {
  organizationId: string;
  tableName: string;
  recordId: string;
  action: AuditAction;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  changedBy: string;
  ipAddress?: string;
}

export class AuditService {
  /**
   * Log a CREATE audit event.
   */
  async logCreate(
    tableName: string,
    recordId: string,
    newValues: unknown,
    organizationId?: string
  ): Promise<void> {
    const context = getRequestContext();
    await this.write({
      organizationId: organizationId ?? context.organizationId ?? "unknown",
      tableName,
      recordId,
      action: "CREATE",
      newValues: this.sanitizeForAudit(newValues),
      changedBy: context.userId ?? "system",
      ipAddress: context.ipAddress,
    });
  }

  /**
   * Log an UPDATE audit event with before/after snapshots.
   */
  async logUpdate(
    tableName: string,
    recordId: string,
    oldValues: unknown,
    newValues: unknown,
    organizationId?: string
  ): Promise<void> {
    const context = getRequestContext();
    await this.write({
      organizationId: organizationId ?? context.organizationId ?? "unknown",
      tableName,
      recordId,
      action: "UPDATE",
      oldValues: this.sanitizeForAudit(oldValues),
      newValues: this.sanitizeForAudit(newValues),
      changedBy: context.userId ?? "system",
      ipAddress: context.ipAddress,
    });
  }

  /**
   * Log a DELETE audit event.
   */
  async logDelete(
    tableName: string,
    recordId: string,
    oldValues: unknown,
    organizationId?: string
  ): Promise<void> {
    const context = getRequestContext();
    await this.write({
      organizationId: organizationId ?? context.organizationId ?? "unknown",
      tableName,
      recordId,
      action: "DELETE",
      oldValues: this.sanitizeForAudit(oldValues),
      changedBy: context.userId ?? "system",
      ipAddress: context.ipAddress,
    });
  }

  /**
   * Write audit entry to database and log.
   */
  private async write(entry: AuditEntry): Promise<void> {
    const correlationId = getCorrelationId();

    try {
      await prisma.auditLog.create({
        data: {
          organizationId: entry.organizationId,
          tableName: entry.tableName,
          recordId: entry.recordId,
          action: entry.action,
          oldValues: entry.oldValues ?? PrismaJsonNull,
          newValues: entry.newValues ?? PrismaJsonNull,
          changedBy: entry.changedBy,
          transactionId: correlationId,
          ipAddress: entry.ipAddress,
        },
      });
    } catch (error) {
      logger.error("Failed to write audit log", error as Error, {
        tableName: entry.tableName,
        recordId: entry.recordId,
        action: entry.action,
      });
    }

    logger.info(`Audit: ${entry.action} ${entry.tableName}:${entry.recordId}`, {
      action: entry.action,
      tableName: entry.tableName,
      recordId: entry.recordId,
      changedBy: entry.changedBy,
      correlationId,
    });
  }

  /**
   * Strip sensitive fields from audit records.
   */
  private sanitizeForAudit(data: unknown): Record<string, unknown> | null {
    if (!data) return null;

    const raw = data as Record<string, unknown>;
    const sensitiveFields = ["passwordHash", "password", "token", "secret", "refreshToken"];
    const sanitized: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(raw)) {
      if (sensitiveFields.includes(key)) {
        sanitized[key] = "[REDACTED]";
      } else if (typeof value === "object" && value !== null && !Array.isArray(value)) {
        sanitized[key] = this.sanitizeForAudit(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }
}

const PrismaJsonNull = undefined;
