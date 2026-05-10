// ============================================================================
// Domain Event Types — All system events with metadata
// Architecture: "Domain events are the backbone of async flows"
// Naming convention: {domain}.{action} e.g. "invoice.created", "payment.received"
// ============================================================================

export type EventStatus = "pending" | "processing" | "completed" | "failed";

export interface EventMetadata {
  eventId: string;
  eventName: string;
  eventVersion: number;
  correlationId: string;
  causationId?: string;
  occurredAt: string;
  userId?: string;
  organizationId?: string;
  ipAddress?: string;
}

export interface DomainEvent<TData = unknown> {
  metadata: EventMetadata;
  data: TData;
}

// --- Event Name Constants ---
export const EventNames = {
  // Invoices
  INVOICE_CREATED: "invoice.created",
  INVOICE_UPDATED: "invoice.updated",
  INVOICE_DELETED: "invoice.deleted",
  INVOICE_SENT: "invoice.sent",
  INVOICE_APPROVED: "invoice.approved",
  INVOICE_POSTED: "invoice.posted",
  INVOICE_VOIDED: "invoice.voided",
  INVOICE_CANCELLED: "invoice.cancelled",
  INVOICE_STATUS_CHANGED: "invoice.status_changed",
  INVOICE_PAID: "invoice.paid",
  INVOICE_WRITTEN_OFF: "invoice.written_off",

  // Payments
  PAYMENT_CREATED: "payment.created",
  PAYMENT_PROCESSING: "payment.processing",
  PAYMENT_ALLOCATED: "payment.allocated",
  PAYMENT_RECEIVED: "payment.received",
  PAYMENT_OVERPAID: "payment.overpaid",
  PAYMENT_FAILED: "payment.failed",
  PAYMENT_REVERSED: "payment.reversed",
  PAYMENT_RECONCILED: "payment.reconciled",

  // Customers
  CUSTOMER_CREATED: "customer.created",
  CUSTOMER_UPDATED: "customer.updated",
  CUSTOMER_CREDIT_CHANGED: "customer.credit_changed",

  // Credit Notes
  CREDIT_NOTE_CREATED: "credit_note.created",
  CREDIT_NOTE_APPLIED: "credit_note.applied",
  CREDIT_NOTE_APPROVED: "credit_note.approved",

  // Customer Credits (Overpayments)
  CREDIT_CREATED: "credit.created",
  CREDIT_APPLIED: "credit.applied",
  CREDIT_EXPIRED: "credit.expired",
  CREDIT_REFUNDED: "credit.refunded",

  // Accounting
  JOURNAL_POSTED: "journal.posted",
  JOURNAL_REVERSED: "journal.reversed",
  PERIOD_CLOSED: "period.closed",
  PERIOD_REOPENED: "period.reopened",

  // Audit
  AUDIT_TRAIL_CREATED: "audit.trail_created",

  // System
  RECONCILIATION_COMPLETED: "reconciliation.completed",
  REPORT_GENERATED: "report.generated",
  EXPORT_COMPLETED: "export.completed",
} as const;

// --- Event Payload Types ---

export interface InvoiceCreatedPayload {
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  organizationId: string;
  totalAmount: number;
  currency: string;
  dueDate: string;
}

export interface InvoiceApprovedPayload {
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  organizationId: string;
  totalAmount: number;
}

export interface InvoicePostedPayload {
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  organizationId: string;
  totalAmount: number;
  currency: string;
}

export interface InvoiceVoidedPayload {
  invoiceId: string;
  invoiceNumber: string;
  organizationId: string;
  reason: string;
}

export interface InvoiceCancelledPayload {
  invoiceId: string;
  invoiceNumber: string;
  organizationId: string;
  reason: string;
}

export interface InvoiceStatusChangedPayload {
  invoiceId: string;
  invoiceNumber: string;
  organizationId: string;
  fromStatus: string;
  toStatus: string;
}

export interface InvoicePaidPayload {
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  organizationId: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
}

export interface PaymentReceivedPayload {
  paymentId: string;
  paymentNumber: string;
  customerId: string;
  organizationId: string;
  totalAmount: number;
  allocatedAmount: number;
  unallocatedAmount: number;
  currency: string;
  paymentMethod: string;
}

export interface PaymentAllocatedPayload {
  paymentId: string;
  paymentNumber: string;
  allocations: Array<{
    invoiceId: string;
    invoiceNumber: string;
    amount: number;
  }>;
}

export interface PaymentOverpaidPayload {
  paymentId: string;
  customerId: string;
  organizationId: string;
  overpaymentAmount: number;
  creditId: string;
}

export interface JournalPostedPayload {
  journalEntryId: string;
  entryNumber: string;
  organizationId: string;
  entryDate: string;
  entryType: string;
  totalDebit: number;
  totalCredit: number;
}

export interface CreditCreatedPayload {
  creditId: string;
  customerId: string;
  organizationId: string;
  amount: number;
  currency: string;
  source: string;
}

export interface PeriodClosedPayload {
  periodId: string;
  periodName: string;
  organizationId: string;
  fiscalYear: number;
  closedBy: string;
}
