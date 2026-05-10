// ============================================================================
// Base Validation Schemas — Reusable Zod schemas for the ERP domain
// ============================================================================

import { z } from "zod";
import { config } from "@/config";

// --- Identifiers ---
export const uuidSchema = z.string().uuid();

export const organizationIdSchema = z.string().uuid("Invalid organization ID");

export const userIdSchema = z.string().uuid("Invalid user ID");

// --- Money & Financial ---
export const moneySchema = z
  .string()
  .or(z.number())
  .transform((val) => {
    if (typeof val === "string") return parseFloat(val);
    return val;
  })
  .pipe(z.number().min(0, "Amount must be non-negative").max(999999999999.9999));

export const positiveMoneySchema = moneySchema.refine((v) => v > 0, "Amount must be positive");

export const decimalSchema = (precision: number, scale: number) =>
  z
    .string()
    .or(z.number())
    .transform((val) => {
      if (typeof val === "string") return parseFloat(val);
      return val;
    })
    .pipe(z.number().multipleOf(10 ** -scale));

// --- Dates ---
export const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");

export const dateSchema = z.date();

export const futureDateSchema = z.date().min(new Date(), "Date must be in the future");

// --- Pagination ---
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(config.pagination.maxPageSize)
    .default(config.pagination.defaultPageSize),
});

// --- Sorting ---
export const sortDirectionSchema = z.enum(["asc", "desc"]).default("desc");

export const sortSchema = <T extends string>(fields: readonly T[]) =>
  z.object({
    sortBy: z.enum(fields).default(fields[0] as T),
    sortDirection: sortDirectionSchema,
  });

// --- Email ---
export const emailSchema = z.string().email().max(320).transform((e) => e.toLowerCase().trim());

export const optionalEmailSchema = emailSchema.optional().nullable();

// --- Currency ---
export const currencyCodeSchema = z.string().length(3).toUpperCase();

// --- Phone ---
export const phoneSchema = z
  .string()
  .regex(/^[+]?[\d\s()-]{7,20}$/, "Invalid phone number")
  .optional()
  .nullable();

// --- Soft Delete ---
export const softDeleteSchema = z.object({
  deletedAt: z.date().nullable().optional(),
});

// --- Version (Optimistic Locking) ---
export const versionSchema = z.number().int().min(1);

// --- Idempotency ---
export const idempotencyKeySchema = z.string().uuid("Invalid idempotency key");

// --- Address ---
export const addressSchema = z.object({
  line1: z.string().min(1).max(255),
  line2: z.string().max(255).optional().nullable(),
  city: z.string().min(1).max(100),
  state: z.string().min(1).max(100),
  postalCode: z.string().min(1).max(20),
  country: z.string().length(2, "Use ISO 3166-1 alpha-2 country code"),
});

// --- Tenant Scoped Query ---
export const tenantQuerySchema = z.object({
  organizationId: organizationIdSchema,
});

// --- Search ---
export const searchSchema = z.object({
  query: z.string().min(1).max(200).optional(),
});
