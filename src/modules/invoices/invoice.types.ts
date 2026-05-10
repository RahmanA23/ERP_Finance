import { z } from "zod";
import { paginationSchema, sortSchema } from "@/lib/validation/base-schema";

export enum InvoiceStatus {
  DRAFT = "DRAFT",
  PENDING_APPROVAL = "PENDING_APPROVAL",
  APPROVED = "APPROVED",
  POSTED = "POSTED",
  PARTIALLY_PAID = "PARTIALLY_PAID",
  PAID = "PAID",
  VOID = "VOID",
  CANCELLED = "CANCELLED",
}

export const InvoiceStatusSchema = z.nativeEnum(InvoiceStatus);

export type DiscountType = "PERCENTAGE" | "FIXED";

export const VALID_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  [InvoiceStatus.DRAFT]: [InvoiceStatus.PENDING_APPROVAL, InvoiceStatus.CANCELLED],
  [InvoiceStatus.PENDING_APPROVAL]: [InvoiceStatus.DRAFT, InvoiceStatus.APPROVED, InvoiceStatus.CANCELLED],
  [InvoiceStatus.APPROVED]: [InvoiceStatus.POSTED, InvoiceStatus.CANCELLED],
  [InvoiceStatus.POSTED]: [InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID, InvoiceStatus.VOID, InvoiceStatus.CANCELLED],
  [InvoiceStatus.PARTIALLY_PAID]: [InvoiceStatus.PAID, InvoiceStatus.CANCELLED],
  [InvoiceStatus.PAID]: [InvoiceStatus.CANCELLED],
  [InvoiceStatus.VOID]: [],
  [InvoiceStatus.CANCELLED]: [],
};

export function isValidTransition(from: InvoiceStatus, to: InvoiceStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isEditableStatus(status: InvoiceStatus): boolean {
  return status === InvoiceStatus.DRAFT;
}

export function isPrePaymentStatus(status: InvoiceStatus): boolean {
  return [InvoiceStatus.DRAFT, InvoiceStatus.PENDING_APPROVAL, InvoiceStatus.APPROVED, InvoiceStatus.POSTED].includes(status);
}

export const invoiceSortFields = [
  "invoiceNumber",
  "invoiceDate",
  "dueDate",
  "status",
  "subtotal",
  "totalAmount",
  "balanceDue",
  "createdAt",
  "updatedAt",
] as const;

export const invoiceLineItemSchema = z.object({
  id: z.string().uuid().optional(),
  lineNumber: z.number().int().min(1),
  description: z.string().min(1).max(2000),
  quantity: z.number().min(0.0001).max(999999999),
  unitPrice: z.number().min(0).max(999999999.9999),
  discountPercent: z.number().min(0).max(100).default(0),
  taxRateId: z.string().uuid().nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export const createInvoiceSchema = z.object({
  customerId: z.string().uuid(),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currencyId: z.string().length(3).toUpperCase(),
  exchangeRate: z.number().min(0).max(999999.999999).default(1),
  discountPercent: z.number().min(0).max(100).default(0),
  discountType: z.enum(["PERCENTAGE", "FIXED"]).default("PERCENTAGE"),
  notes: z.string().max(5000).nullable().optional(),
  terms: z.string().max(5000).nullable().optional(),
  lineItems: z.array(invoiceLineItemSchema).min(1, "At least one line item is required"),
});

export const updateInvoiceSchema = z.object({
  customerId: z.string().uuid().optional(),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  currencyId: z.string().length(3).toUpperCase().optional(),
  exchangeRate: z.number().min(0).max(999999.999999).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  discountType: z.enum(["PERCENTAGE", "FIXED"]).optional(),
  notes: z.string().max(5000).nullable().optional(),
  terms: z.string().max(5000).nullable().optional(),
  lineItems: z.array(invoiceLineItemSchema).min(1).optional(),
});

export const approveInvoiceSchema = z.object({
  approvalNote: z.string().max(2000).nullable().optional(),
});

export const postInvoiceSchema = z.object({
  postingNote: z.string().max(2000).nullable().optional(),
});

export const voidInvoiceSchema = z.object({
  reason: z.string().min(1).max(2000),
});

export const cancelInvoiceSchema = z.object({
  reason: z.string().min(1).max(2000),
});

export const invoiceQuerySchema = paginationSchema.merge(
  sortSchema(invoiceSortFields)
).merge(
  z.object({
    search: z.string().max(200).optional(),
    status: z.nativeEnum(InvoiceStatus).optional(),
    customerId: z.string().uuid().optional(),
    dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    dueDateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    dueDateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    minAmount: z.number().min(0).optional(),
    maxAmount: z.number().min(0).optional(),
    isOverdue: z.boolean().optional(),
    includeDeleted: z.boolean().default(false),
  })
);

export interface InvoiceLineItemDTO {
  id: string;
  invoiceId: string;
  lineNumber: number;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  taxRateId: string | null;
  taxAmount: number;
  totalAmount: number;
  lineTotal: number;
  sortOrder: number;
}

export interface InvoiceDTO {
  id: string;
  organizationId: string;
  customerId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  status: InvoiceStatus;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  discountType: string | null;
  taxTotal: number;
  totalAmount: number;
  balanceDue: number;
  currencyId: string;
  exchangeRate: number;
  notes: string | null;
  terms: string | null;
  createdBy: string;
  updatedBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  postedBy: string | null;
  postedAt: string | null;
  voidedBy: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  cancelledBy: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
  lineItems: InvoiceLineItemDTO[];
}

export interface InvoiceSummaryDTO {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  invoiceDate: string;
  dueDate: string;
  status: InvoiceStatus;
  totalAmount: number;
  balanceDue: number;
  currencyId: string;
  createdAt: string;
}

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
export type InvoiceQueryParams = z.infer<typeof invoiceQuerySchema>;
