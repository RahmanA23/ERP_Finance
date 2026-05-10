// ============================================================================
// Pagination, Filtering & Sorting Schemas + Helpers
// ============================================================================

import { z } from "zod";
import { paginationSchema, sortSchema } from "./base-schema";

// --- Filter Operators ---
export const filterOperatorSchema = z.enum([
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "contains",
  "startsWith",
  "endsWith",
  "in",
  "notIn",
  "between",
  "isNull",
  "isNotNull",
]);

// --- Single Filter ---
export const filterSchema = z.object({
  field: z.string().min(1),
  operator: filterOperatorSchema,
  value: z.unknown(),
});

// --- Filter Group ---
export const filterGroupSchema = z.object({
  logic: z.enum(["AND", "OR"]).default("AND"),
  filters: z.array(filterSchema),
});

// --- Combined Query Schema ---
export function querySchema<T extends string>(sortFields: readonly T[]) {
  return paginationSchema.merge(sortSchema(sortFields)).merge(
    z.object({
      search: z.string().max(200).optional(),
      filters: filterGroupSchema.optional(),
    })
  );
}

// --- Query Result Metadata ---
export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

// --- Paginated Result ---
export interface PaginatedResult<T> {
  data: T[];
  meta: PaginationMeta;
}

// --- Query Params ---
export interface QueryParams {
  page: number;
  pageSize: number;
  sortBy: string;
  sortDirection: "asc" | "desc";
  search?: string;
  filters?: {
    logic: "AND" | "OR";
    filters: Array<{
      field: string;
      operator: string;
      value: unknown;
    }>;
  };
}

// --- Helper: Build Pagination Meta ---
export function buildPaginationMeta(
  total: number,
  page: number,
  pageSize: number
): PaginationMeta {
  const totalPages = Math.ceil(total / pageSize);
  return {
    page,
    pageSize,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

// --- Helper: Calculate Prisma skip/take ---
export function prismaPageParams(page: number, pageSize: number) {
  return {
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

// --- Helper: Build Prisma orderBy ---
export function prismaOrderBy(sortBy: string, sortDirection: "asc" | "desc") {
  return { [sortBy]: sortDirection };
}

// --- Helper: Build Prisma where from filters ---
export function prismaWhereClause(
  filters?: { logic: "AND" | "OR"; filters: Array<{ field: string; operator: string; value: unknown }> },
  search?: string,
  searchFields?: string[]
): Record<string, unknown> {
  const conditions: Record<string, unknown>[] = [];

  if (filters?.filters) {
    for (const f of filters.filters) {
      const filterCondition = buildPrismaFilter(f.field, f.operator, f.value);
      if (filterCondition) conditions.push(filterCondition);
    }
  }

  if (search && searchFields && searchFields.length > 0) {
    const searchConditions = searchFields.map((field) => ({
      [field]: { contains: search, mode: "insensitive" as const },
    }));
    conditions.push({ OR: searchConditions });
  }

  if (conditions.length === 0) return {};
  if (conditions.length === 1) return conditions[0];
  return { [filters?.logic === "OR" ? "OR" : "AND"]: conditions };
}

function buildPrismaFilter(
  field: string,
  operator: string,
  value: unknown
): Record<string, unknown> | null {
  switch (operator) {
    case "eq":
      return { [field]: value };
    case "neq":
      return { [field]: { not: value } };
    case "gt":
      return { [field]: { gt: value } };
    case "gte":
      return { [field]: { gte: value } };
    case "lt":
      return { [field]: { lt: value } };
    case "lte":
      return { [field]: { lte: value } };
    case "contains":
      return { [field]: { contains: value, mode: "insensitive" } };
    case "startsWith":
      return { [field]: { startsWith: value } };
    case "endsWith":
      return { [field]: { endsWith: value } };
    case "in":
      return { [field]: { in: value as unknown[] } };
    case "notIn":
      return { [field]: { notIn: value as unknown[] } };
    case "between": {
      const [min, max] = value as [unknown, unknown];
      return { [field]: { gte: min, lte: max } };
    }
    case "isNull":
      return { [field]: null };
    case "isNotNull":
      return { [field]: { not: null } };
    default:
      return null;
  }
}
