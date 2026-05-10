// ============================================================================
// Transactional Service — Extends BaseService with transaction support
// For financial operations that require ACID guarantees
// ============================================================================

import { BaseService } from "./base.service";
import { transactionManager } from "@/server/transactions/transaction-manager";
import type { BaseRepository } from "@/server/repositories/base.repository";
import { EventBus } from "@/lib/events/event-bus";
import { AuditService } from "@/server/audit/audit.service";
import { logger } from "@/lib/logger/logger";
import { eventBus } from "@/lib/events/event-bus";

export abstract class TransactionalBaseService<
  TEntity extends { id: string; version?: number | null },
  TCreateInput,
  TUpdateInput = Partial<TCreateInput>
> extends BaseService<TEntity, TCreateInput, TUpdateInput> {
  constructor(
    repository: BaseRepository<TEntity>,
    entityName: string,
    eventBusInstance: EventBus = eventBus,
    auditServiceInstance: AuditService = new AuditService(),
    serviceLogger = logger
  ) {
    super(repository, entityName, eventBusInstance, auditServiceInstance, serviceLogger);
  }

  /**
   * Execute a financial operation within a serializable transaction.
   * Automatically retries on serialization conflicts.
   */
  protected async executeSerializable<T>(
    fn: (tx: any) => Promise<T>,
    description?: string
  ): Promise<T> {
    return transactionManager.executeSerializable(fn, { description });
  }

  /**
   * Execute within a read-committed transaction for non-critical ops.
   */
  protected async executeReadCommitted<T>(
    fn: (tx: any) => Promise<T>
  ): Promise<T> {
    return transactionManager.executeReadCommitted(fn);
  }

  /**
   * Execute with a customer-level advisory lock.
   * Use for payment allocation to prevent concurrent operations.
   */
  protected async withCustomerLock<T>(
    customerId: string,
    fn: () => Promise<T>
  ): Promise<T> {
    return transactionManager.withCustomerLock(customerId, fn);
  }

  /**
   * Acquire a named advisory lock.
   */
  protected async withNamedLock<T>(
    lockName: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const acquired = await transactionManager.acquireNamedLock(lockName);
    if (!acquired) {
      throw new Error(`Could not acquire lock: ${lockName}`);
    }
    return fn();
  }
}
