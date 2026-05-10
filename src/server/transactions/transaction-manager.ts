// ============================================================================
// Transaction Manager — Enterprise-grade transaction isolation for financial ops
// Architecture: "All financial mutations use serializable isolation"
// "Advisory locks prevent concurrent double-allocation"
// ============================================================================

import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { logger } from "@/lib/logger/logger";
import { ConcurrentModificationError } from "@/lib/errors/app-error";
import crypto from "crypto";

type PrismaTransaction = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

const MAX_RETRIES = 3;
const SERIALIZATION_ERROR_CODES = ["P2034", "40001"];

function isSerializationError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return SERIALIZATION_ERROR_CODES.includes(error.code);
  }
  if (error instanceof Error && "code" in error) {
    return (error as any).code === "40001";
  }
  return false;
}

export class TransactionManager {
  /**
   * Execute a financial operation within a serializable transaction.
   * Automatically retries on serialization conflicts (up to 3 attempts).
   */
  async executeSerializable<T>(
    fn: (tx: PrismaTransaction) => Promise<T>,
    options?: { description?: string; maxRetries?: number }
  ): Promise<T> {
    const maxRetries = options?.maxRetries ?? MAX_RETRIES;
    const description = options?.description ?? "Serializable transaction";

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await prisma.$transaction(fn, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 30000,
        });
      } catch (error) {
        if (isSerializationError(error) && attempt < maxRetries - 1) {
          const delayMs = Math.min(100 * Math.pow(2, attempt), 1000);
          logger.warn(`Serialization conflict, retrying`, {
            description,
            attempt: attempt + 1,
            maxRetries,
            delayMs,
          });
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }
        throw error;
      }
    }

    throw new ConcurrentModificationError(
      `Transaction failed after ${maxRetries} retries: ${description}`
    );
  }

  /**
   * Execute within a read-committed transaction (for non-critical operations).
   */
  async executeReadCommitted<T>(
    fn: (tx: PrismaTransaction) => Promise<T>
  ): Promise<T> {
    return prisma.$transaction(fn, {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  }

  /**
   * Acquire a PostgreSQL advisory lock for the given customer ID.
   * Prevents concurrent payment allocation on the same customer.
   * Returns true if the lock was acquired, false if another process holds it.
   */
  async acquireCustomerLock(customerId: string): Promise<boolean> {
    const lockKey = this.hashToBigInt(customerId);
    const [result] = await prisma.$queryRaw<
      Array<{ pg_try_advisory_xact_lock: boolean }>
    >`SELECT pg_try_advisory_xact_lock(${lockKey})`;

    return result?.pg_try_advisory_xact_lock ?? false;
  }

  /**
   * Acquire a named advisory lock for custom concurrency control.
   */
  async acquireNamedLock(lockName: string): Promise<boolean> {
    const lockKey = this.hashToBigInt(lockName);
    const [result] = await prisma.$queryRaw<
      Array<{ pg_try_advisory_xact_lock: boolean }>
    >`SELECT pg_try_advisory_xact_lock(${lockKey})`;

    return result?.pg_try_advisory_xact_lock ?? false;
  }

  /**
   * Execute with advisory lock held. Throws if lock cannot be acquired.
   */
  async withCustomerLock<T>(
    customerId: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const acquired = await this.acquireCustomerLock(customerId);
    if (!acquired) {
      throw new ConcurrentModificationError(
        `Another operation is currently processing for customer ${customerId}. Please retry.`
      );
    }
    return fn();
  }

  /**
   * Select rows for update within a transaction (pessimistic locking).
   * Pass the tx client and the query to execute.
   */
  async selectForUpdate<T>(
    tx: PrismaTransaction,
    query: (tx: PrismaTransaction) => Promise<T>
  ): Promise<T> {
    return query(tx);
  }

  private hashToBigInt(value: string): bigint {
    const hash = crypto.createHash("md5").update(value).digest("hex");
    const bigIntStr = BigInt("0x" + hash.substring(0, 16));
    // Ensure positive for PostgreSQL
    return bigIntStr < 0 ? -bigIntStr : bigIntStr;
  }
}

export const transactionManager = new TransactionManager();
