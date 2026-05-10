// ============================================================================
// Base Repository — Generic CRUD abstraction over Prisma
// Architecture: "Repositories encapsulate all Prisma interactions"
// "Repositories handle transactions, eager loading strategies, query optimisation"
// ============================================================================

import { prisma } from "@/server/db/prisma";
import type { PaginatedResult, PaginationMeta, QueryParams } from "@/lib/validation/pagination";
import { buildPaginationMeta, prismaPageParams, prismaOrderBy, prismaWhereClause } from "@/lib/validation/pagination";
import { NotFoundError, OptimisticLockError } from "@/lib/errors/app-error";

type PrismaTransaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

type PrismaDelegate = {
  findUnique: (args: any) => any;
  findFirst: (args: any) => any;
  findMany: (args: any) => any;
  create: (args: any) => any;
  update: (args: any) => any;
  delete: (args: any) => any;
  count: (args: any) => any;
  upsert: (args: any) => any;
};

export interface FindManyOptions {
  where?: Record<string, unknown>;
  orderBy?: Record<string, string>;
  skip?: number;
  take?: number;
  include?: Record<string, unknown>;
  select?: Record<string, unknown>;
}

export abstract class BaseRepository<TEntity extends { id: string; version?: number | null }> {
  constructor(
    protected readonly delegate: PrismaDelegate,
    protected readonly entityName: string
  ) {}

  async findById(
    id: string,
    options?: { include?: Record<string, unknown>; select?: Record<string, unknown> }
  ): Promise<TEntity | null> {
    return this.delegate.findUnique({
      where: { id },
      ...(options?.include ? { include: options.include } : {}),
      ...(options?.select ? { select: options.select } : {}),
    }) as Promise<TEntity | null>;
  }

  async findByIdOrThrow(
    id: string,
    options?: { include?: Record<string, unknown>; select?: Record<string, unknown> }
  ): Promise<TEntity> {
    const entity = await this.findById(id, options);
    if (!entity) throw new NotFoundError(this.entityName);
    return entity;
  }

  async findFirst(
    where: Record<string, unknown>,
    options?: { orderBy?: Record<string, string>; include?: Record<string, unknown> }
  ): Promise<TEntity | null> {
    return this.delegate.findFirst({
      where,
      ...(options?.orderBy ? { orderBy: options.orderBy } : {}),
      ...(options?.include ? { include: options.include } : {}),
    }) as Promise<TEntity | null>;
  }

  async findMany(options: FindManyOptions = {}): Promise<TEntity[]> {
    return this.delegate.findMany(options) as Promise<TEntity[]>;
  }

  async findManyPaginated(
    params: QueryParams,
    searchFields?: string[],
    additionalWhere?: Record<string, unknown>
  ): Promise<PaginatedResult<TEntity>> {
    const where = {
      ...prismaWhereClause(params.filters, params.search, searchFields),
      ...additionalWhere,
    };

    const [total, data] = await Promise.all([
      this.delegate.count({ where }) as Promise<number>,
      this.delegate.findMany({
        where,
        orderBy: prismaOrderBy(params.sortBy, params.sortDirection),
        ...prismaPageParams(params.page, params.pageSize),
      }) as Promise<TEntity[]>,
    ]);

    return {
      data,
      meta: buildPaginationMeta(total, params.page, params.pageSize),
    };
  }

  async create(data: Record<string, unknown>): Promise<TEntity> {
    return this.delegate.create({ data }) as Promise<TEntity>;
  }

  async update(
    id: string,
    data: Record<string, unknown>,
    options?: { expectedVersion?: number }
  ): Promise<TEntity> {
    if (options?.expectedVersion !== undefined) {
      const current = await this.findByIdOrThrow(id);
      if (current.version !== options.expectedVersion) {
        throw new OptimisticLockError(this.entityName);
      }
      data.version = { increment: 1 };
    }

    return this.delegate.update({
      where: { id },
      data,
    }) as Promise<TEntity>;
  }

  async upsert(
    where: Record<string, unknown>,
    create: Record<string, unknown>,
    update: Record<string, unknown>
  ): Promise<TEntity> {
    return this.delegate.upsert({
      where,
      create,
      update,
    }) as Promise<TEntity>;
  }

  async softDelete(id: string): Promise<TEntity> {
    return this.delegate.update({
      where: { id },
      data: { deletedAt: new Date() },
    }) as Promise<TEntity>;
  }

  async hardDelete(id: string): Promise<TEntity> {
    return this.delegate.delete({ where: { id } }) as Promise<TEntity>;
  }

  async exists(where: Record<string, unknown>): Promise<boolean> {
    const count = await this.delegate.count({ where }) as Promise<number>;
    return count > 0;
  }

  async count(where?: Record<string, unknown>): Promise<number> {
    return this.delegate.count({ where: where ?? {} }) as Promise<number>;
  }
}

// --- Extendable with transaction support ---
export abstract class TxBaseRepository<
  TEntity extends { id: string; version?: number | null }
> extends BaseRepository<TEntity> {
  protected async withTx<T>(fn: (tx: PrismaTransaction) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
