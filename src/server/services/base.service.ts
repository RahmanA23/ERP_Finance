// ============================================================================
// Base Service — Reusable service layer for domain modules
// Architecture: "Services contain all business logic and orchestration"
// "Services call repositories for data access and emit domain events"
// ============================================================================

import { BaseRepository } from "@/server/repositories/base.repository";
import { EventBus, eventBus } from "@/lib/events/event-bus";
import { eventPublisher } from "@/lib/events/event-publisher";
import { AuditService } from "@/server/audit/audit.service";
import { logger } from "@/lib/logger/logger";
import { getCorrelationId, getRequestContext } from "@/lib/logger/correlation";
import type { PaginatedResult, QueryParams } from "@/lib/validation/pagination";
import {
  NotFoundError,
  BusinessRuleViolation,
  ValidationError,
} from "@/lib/errors/app-error";

export interface ServiceOptions {
  skipAudit?: boolean;
  skipEvents?: boolean;
  correlationId?: string;
}

export abstract class BaseService<
  TEntity extends { id: string; version?: number | null },
  TCreateInput,
  TUpdateInput = Partial<TCreateInput>
> {
  constructor(
    protected readonly repository: BaseRepository<TEntity>,
    protected readonly entityName: string,
    protected readonly eventBusInstance: EventBus = eventBus,
    protected readonly auditServiceInstance: AuditService = new AuditService(),
    protected readonly serviceLogger = logger
  ) {}

  async findById(id: string, options?: { include?: Record<string, unknown> }): Promise<TEntity> {
    return this.repository.findByIdOrThrow(id, options);
  }

  async findMany(options?: {
    where?: Record<string, unknown>;
    orderBy?: Record<string, string>;
    include?: Record<string, unknown>;
  }): Promise<TEntity[]> {
    return this.repository.findMany(options ?? {});
  }

  async findManyPaginated(
    params: QueryParams,
    searchFields?: string[],
    additionalWhere?: Record<string, unknown>
  ): Promise<PaginatedResult<TEntity>> {
    return this.repository.findManyPaginated(params, searchFields, additionalWhere);
  }

  async exists(where: Record<string, unknown>): Promise<boolean> {
    return this.repository.exists(where);
  }

  async create(data: TCreateInput, options?: ServiceOptions): Promise<TEntity> {
    await this.validateCreate(data);

    const entity = await this.repository.create(data as unknown as Record<string, unknown>);

    if (!options?.skipAudit) {
      await this.auditServiceInstance.logCreate(this.entityName, entity.id, entity);
    }

    if (!options?.skipEvents) {
      await this.publishCreatedEvent(entity, options);
    }

    this.serviceLogger.info(`${this.entityName} created`, {
      entityId: entity.id,
      correlationId: options?.correlationId ?? getCorrelationId(),
    });

    return entity;
  }

  async update(
    id: string,
    data: TUpdateInput,
    options?: ServiceOptions & { expectedVersion?: number }
  ): Promise<TEntity> {
    const existing = await this.repository.findByIdOrThrow(id);
    await this.validateUpdate(id, data, existing);

    const entity = await this.repository.update(
      id,
      data as unknown as Record<string, unknown>,
      { expectedVersion: options?.expectedVersion }
    );

    if (!options?.skipAudit) {
      await this.auditServiceInstance.logUpdate(this.entityName, entity.id, existing, entity);
    }

    if (!options?.skipEvents) {
      await this.publishUpdatedEvent(entity, existing, options);
    }

    this.serviceLogger.info(`${this.entityName} updated`, {
      entityId: id,
      correlationId: options?.correlationId ?? getCorrelationId(),
    });

    return entity;
  }

  async softDelete(
    id: string,
    options?: ServiceOptions
  ): Promise<TEntity> {
    const existing = await this.repository.findByIdOrThrow(id);
    await this.validateDelete(id, existing);

    const entity = await this.repository.softDelete(id);

    if (!options?.skipAudit) {
      await this.auditServiceInstance.logDelete(this.entityName, entity.id, existing);
    }

    if (!options?.skipEvents) {
      await this.publishDeletedEvent(entity, options);
    }

    this.serviceLogger.info(`${this.entityName} deleted`, {
      entityId: id,
      correlationId: options?.correlationId ?? getCorrelationId(),
    });

    return entity;
  }

  // --- Hook methods (override in subclasses) ---

  protected async validateCreate(_data: TCreateInput): Promise<void> {
    // Override in subclass
  }

  protected async validateUpdate(
    _id: string,
    _data: TUpdateInput,
    _existing: TEntity
  ): Promise<void> {
    // Override in subclass
  }

  protected async validateDelete(_id: string, _existing: TEntity): Promise<void> {
    // Override in subclass
  }

  protected async publishCreatedEvent(_entity: TEntity, _options?: ServiceOptions): Promise<void> {
    // Override in subclass
  }

  protected async publishUpdatedEvent(
    _entity: TEntity,
    _before: TEntity,
    _options?: ServiceOptions
  ): Promise<void> {
    // Override in subclass
  }

  protected async publishDeletedEvent(_entity: TEntity, _options?: ServiceOptions): Promise<void> {
    // Override in subclass
  }

  protected async publishEvent(eventName: string, data: unknown): Promise<void> {
    const context = getRequestContext();
    await eventBus.publish(eventName, data, {
      userId: context.userId,
      organizationId: context.organizationId,
    });
    // Also publish to RabbitMQ for async consumers
    // (wrapped event with full metadata)
  }
}
