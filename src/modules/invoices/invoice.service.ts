import { prisma } from "@/server/db/prisma";
import { TransactionalBaseService } from "@/server/services/transactional.service";
import { InvoiceRepository } from "./invoice.repository";
import { eventBus } from "@/lib/events/event-bus";
import { AuditService } from "@/server/audit/audit.service";
import { logger } from "@/lib/logger/logger";
import { getRequestContext } from "@/lib/logger/correlation";
import {
  BusinessRuleViolation,
  NotFoundError,
  ValidationError,
} from "@/lib/errors/app-error";
import {
  InvoiceStatus,
  isValidTransition,
  isEditableStatus,
  type CreateInvoiceInput,
  type UpdateInvoiceInput,
  type InvoiceDTO,
  type InvoiceLineItemDTO,
  type InvoiceQueryParams,
  type InvoiceSummaryDTO,
} from "./invoice.types";
import { roundMoney, multiply, add, subtract, sum } from "@/lib/utils/financial";

type PrismaInvoice = any;
type PrismaLineItem = any;

function toInvoiceDTO(invoice: PrismaInvoice): InvoiceDTO {
  return {
    id: invoice.id,
    organizationId: invoice.organizationId,
    customerId: invoice.customerId,
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: invoice.invoiceDate instanceof Date
      ? invoice.invoiceDate.toISOString().split("T")[0]
      : String(invoice.invoiceDate),
    dueDate: invoice.dueDate instanceof Date
      ? invoice.dueDate.toISOString().split("T")[0]
      : String(invoice.dueDate),
    status: invoice.status as InvoiceStatus,
    subtotal: Number(invoice.subtotal),
    discountPercent: Number(invoice.discountPercent ?? 0),
    discountAmount: Number(invoice.discountAmount ?? 0),
    discountType: invoice.discountType ?? "PERCENTAGE",
    taxTotal: Number(invoice.taxTotal),
    totalAmount: Number(invoice.totalAmount),
    balanceDue: Number(invoice.balanceDue),
    currencyId: invoice.currencyId,
    exchangeRate: Number(invoice.exchangeRate ?? 1),
    notes: invoice.notes ?? null,
    terms: invoice.terms ?? null,
    createdBy: invoice.createdBy,
    updatedBy: invoice.updatedBy ?? null,
    approvedBy: invoice.approvedBy ?? null,
    approvedAt: invoice.approvedAt?.toISOString() ?? null,
    postedBy: invoice.postedBy ?? null,
    postedAt: invoice.postedAt?.toISOString() ?? null,
    voidedBy: invoice.voidedBy ?? null,
    voidedAt: invoice.voidedAt?.toISOString() ?? null,
    voidReason: invoice.voidReason ?? null,
    cancelledBy: invoice.cancelledBy ?? null,
    cancelledAt: invoice.cancelledAt?.toISOString() ?? null,
    cancelReason: invoice.cancelReason ?? null,
    createdAt: invoice.createdAt.toISOString(),
    updatedAt: invoice.updatedAt.toISOString(),
    deletedAt: invoice.deletedAt?.toISOString() ?? null,
    version: invoice.version,
    lineItems: (invoice.lineItems ?? []).map(toLineItemDTO),
  };
}

function toLineItemDTO(item: PrismaLineItem): InvoiceLineItemDTO {
  return {
    id: item.id,
    invoiceId: item.invoiceId,
    lineNumber: item.lineNumber,
    description: item.description,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    discountPercent: Number(item.discountPercent ?? 0),
    discountAmount: Number(item.discountAmount ?? 0),
    taxRateId: item.taxRateId ?? null,
    taxAmount: Number(item.taxAmount),
    totalAmount: Number(item.totalAmount),
    lineTotal: Number(item.lineTotal ?? item.totalAmount),
    sortOrder: item.sortOrder,
  };
}

interface CalculatedLineItem {
  lineNumber: number;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  taxRateId: string | null | undefined;
  taxAmount: number;
  lineTotal: number;
  totalAmount: number;
  sortOrder: number;
}

interface CalculatedTotals {
  subtotal: number;
  discountAmount: number;
  taxTotal: number;
  totalAmount: number;
}

export class InvoiceService {
  private repo = new InvoiceRepository();
  private auditService = new AuditService();

  async create(
    organizationId: string,
    userId: string,
    input: CreateInvoiceInput
  ): Promise<InvoiceDTO> {
    const context = getRequestContext();

    const customer = await prisma.customer.findFirst({
      where: { id: input.customerId, organizationId, deletedAt: null },
    });
    if (!customer) throw new NotFoundError("Customer");

    const invoiceNumber = await prisma.$transaction(async (tx) => {
      return this.repo.getNextInvoiceNumber(organizationId, tx as any);
    });

    const invoiceDate = new Date(input.invoiceDate);
    const dueDate = new Date(input.dueDate);

    if (dueDate < invoiceDate) {
      throw new ValidationError("Due date cannot be before invoice date");
    }

    const totals = await this.calculateTotals(input.lineItems, input.discountPercent, input.discountType);

    const created = await this.repo.createWithItems(
      {
        organizationId,
        customerId: input.customerId,
        invoiceNumber,
        invoiceDate,
        dueDate,
        status: InvoiceStatus.DRAFT,
        subtotal: totals.subtotal,
        discountPercent: input.discountPercent,
        discountAmount: totals.discountAmount,
        discountType: input.discountType,
        taxTotal: totals.taxTotal,
        totalAmount: totals.totalAmount,
        balanceDue: totals.totalAmount,
        currencyId: input.currencyId,
        exchangeRate: input.exchangeRate ?? 1,
        notes: input.notes ?? null,
        terms: input.terms ?? null,
        createdBy: userId,
        updatedBy: userId,
      },
      input.lineItems.map((li) => {
        const lineTotals = this.calculateLineItemTotals(
          li.quantity,
          li.unitPrice,
          li.discountPercent,
          li.taxRateId ?? null
        );
        return {
          lineNumber: li.lineNumber,
          description: li.description,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
          discountPercent: li.discountPercent,
          discountAmount: lineTotals.discountAmount,
          taxRateId: li.taxRateId ?? null,
          taxAmount: lineTotals.taxAmount,
          totalAmount: lineTotals.totalAmount,
          lineTotal: lineTotals.lineTotal,
          sortOrder: li.sortOrder ?? li.lineNumber,
        };
      })
    );

    await this.auditService.logCreate("invoice", created.id, {
      invoiceNumber,
      customerId: input.customerId,
      totalAmount: totals.totalAmount,
    }, organizationId);

    await eventBus.publish("invoice.created", {
      invoiceId: created.id,
      invoiceNumber,
      customerId: input.customerId,
      organizationId,
      totalAmount: totals.totalAmount,
      currency: input.currencyId,
      dueDate: input.dueDate,
    }, {
      userId,
      organizationId,
      correlationId: context.correlationId,
    });

    logger.info("Invoice created", {
      invoiceId: created.id,
      invoiceNumber,
      organizationId,
      correlationId: context.correlationId,
    });

    return toInvoiceDTO(created);
  }

  async update(
    organizationId: string,
    userId: string,
    id: string,
    input: UpdateInvoiceInput
  ): Promise<InvoiceDTO> {
    const context = getRequestContext();
    const existing = await this.repo.findByOrgAndIdOrThrow(organizationId, id);

    if (!isEditableStatus(existing.status as InvoiceStatus)) {
      throw new BusinessRuleViolation(
        `Cannot update invoice in ${existing.status} status. Only DRAFT invoices can be updated.`
      );
    }

    if (input.customerId) {
      const customer = await prisma.customer.findFirst({
        where: { id: input.customerId, organizationId, deletedAt: null },
      });
      if (!customer) throw new NotFoundError("Customer");
    }

    const lineItems = input.lineItems ?? (existing as any).lineItems ?? [];
    const discountPercent = input.discountPercent ?? Number(existing.discountPercent ?? 0);
    const discountType = input.discountType ?? (existing as any).discountType ?? "PERCENTAGE";

    const totals = await this.calculateTotals(lineItems, discountPercent, discountType);

    const data: any = {
      updatedBy: userId,
      updatedAt: new Date(),
      subtotal: totals.subtotal,
      discountPercent,
      discountAmount: totals.discountAmount,
      discountType,
      taxTotal: totals.taxTotal,
      totalAmount: totals.totalAmount,
      balanceDue: totals.totalAmount - (Number(existing.totalAmount) - Number(existing.balanceDue)),
    };

    if (input.customerId) data.customerId = input.customerId;
    if (input.invoiceDate) data.invoiceDate = new Date(input.invoiceDate);
    if (input.dueDate) data.dueDate = new Date(input.dueDate);
    if (input.currencyId) data.currencyId = input.currencyId;
    if (input.exchangeRate !== undefined) data.exchangeRate = input.exchangeRate;
    if (input.notes !== undefined) data.notes = input.notes;
    if (input.terms !== undefined) data.terms = input.terms;

    const lineItemData = input.lineItems
      ? input.lineItems.map((li) => {
          const lineTotals = this.calculateLineItemTotals(
            li.quantity,
            li.unitPrice,
            li.discountPercent,
            li.taxRateId ?? null
          );
          return {
            lineNumber: li.lineNumber,
            description: li.description,
            quantity: li.quantity,
            unitPrice: li.unitPrice,
            discountPercent: li.discountPercent,
            discountAmount: lineTotals.discountAmount,
            taxRateId: li.taxRateId ?? null,
            taxAmount: lineTotals.taxAmount,
            totalAmount: lineTotals.totalAmount,
            lineTotal: lineTotals.lineTotal,
            sortOrder: li.sortOrder ?? li.lineNumber,
          };
        })
      : undefined;

    const updated = await this.repo.updateWithItems(id, data, lineItemData);

    await this.auditService.logUpdate("invoice", id, existing, updated, organizationId);

    await eventBus.publish("invoice.updated", {
      invoiceId: id,
      invoiceNumber: updated.invoiceNumber,
      organizationId,
    }, {
      userId,
      organizationId,
      correlationId: context.correlationId,
    });

    logger.info("Invoice updated", {
      invoiceId: id,
      organizationId,
      correlationId: context.correlationId,
    });

    return toInvoiceDTO(updated);
  }

  async softDelete(organizationId: string, userId: string, id: string): Promise<void> {
    const existing = await this.repo.findByOrgAndIdOrThrow(organizationId, id);

    if (existing.status !== InvoiceStatus.DRAFT) {
      throw new BusinessRuleViolation(
        "Only DRAFT invoices can be deleted. Use Cancel or Void for other statuses."
      );
    }

    await prisma.invoice.update({
      where: { id },
      data: { deletedAt: new Date(), updatedBy: userId },
    });

    await this.auditService.logDelete("invoice", id, existing, organizationId);

    logger.info("Invoice soft deleted", { invoiceId: id, organizationId });
  }

  async submitForApproval(
    organizationId: string,
    userId: string,
    id: string
  ): Promise<InvoiceDTO> {
    return this.transitionStatus(organizationId, userId, id, InvoiceStatus.PENDING_APPROVAL);
  }

  async approve(
    organizationId: string,
    userId: string,
    id: string,
  ): Promise<InvoiceDTO> {
    const context = getRequestContext();
    const invoice = await this.repo.findByOrgAndIdOrThrow(organizationId, id);

    if (invoice.status !== InvoiceStatus.PENDING_APPROVAL) {
      throw new BusinessRuleViolation(
        `Cannot approve invoice in ${invoice.status} status. Invoice must be PENDING_APPROVAL.`
      );
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        status: InvoiceStatus.APPROVED,
        approvedBy: userId,
        approvedAt: new Date(),
        updatedBy: userId,
      },
      include: {
        lineItems: { orderBy: { lineNumber: "asc" } },
        customer: { select: { id: true, name: true } },
        currency: true,
      },
    });

    await this.auditService.logUpdate("invoice", id, invoice, updated, organizationId);

    await eventBus.publish("invoice.approved", {
      invoiceId: id,
      invoiceNumber: updated.invoiceNumber,
      customerId: updated.customerId,
      organizationId,
      totalAmount: Number(updated.totalAmount),
    }, {
      userId,
      organizationId,
      correlationId: context.correlationId,
    });

    logger.info("Invoice approved", { invoiceId: id, organizationId });

    return toInvoiceDTO(updated);
  }

  async post(
    organizationId: string,
    userId: string,
    id: string,
  ): Promise<InvoiceDTO> {
    const context = getRequestContext();
    const invoice = await this.repo.findByOrgAndIdOrThrow(organizationId, id);

    if (invoice.status !== InvoiceStatus.APPROVED) {
      throw new BusinessRuleViolation(
        `Cannot post invoice in ${invoice.status} status. Invoice must be APPROVED.`
      );
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        status: InvoiceStatus.POSTED,
        postedBy: userId,
        postedAt: new Date(),
        balanceDue: Number(invoice.totalAmount),
        updatedBy: userId,
      },
      include: {
        lineItems: { orderBy: { lineNumber: "asc" } },
        customer: { select: { id: true, name: true } },
        currency: true,
      },
    });

    await this.auditService.logUpdate("invoice", id, invoice, updated, organizationId);

    await eventBus.publish("invoice.posted", {
      invoiceId: id,
      invoiceNumber: updated.invoiceNumber,
      customerId: updated.customerId,
      organizationId,
      totalAmount: Number(updated.totalAmount),
      currency: updated.currencyId,
    }, {
      userId,
      organizationId,
      correlationId: context.correlationId,
    });

    logger.info("Invoice posted", { invoiceId: id, organizationId });

    return toInvoiceDTO(updated);
  }

  async void(
    organizationId: string,
    userId: string,
    id: string,
    reason: string
  ): Promise<InvoiceDTO> {
    const context = getRequestContext();
    const invoice = await this.repo.findByOrgAndIdOrThrow(organizationId, id);

    if (invoice.status !== InvoiceStatus.POSTED) {
      throw new BusinessRuleViolation(
        `Cannot void invoice in ${invoice.status} status. Only POSTED invoices can be voided.`
      );
    }

    if (Number(invoice.balanceDue) < Number(invoice.totalAmount)) {
      throw new BusinessRuleViolation(
        "Cannot void an invoice that has received payments. Cancel instead."
      );
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        status: InvoiceStatus.VOID,
        voidedBy: userId,
        voidedAt: new Date(),
        voidReason: reason,
        balanceDue: 0,
        updatedBy: userId,
      },
      include: {
        lineItems: { orderBy: { lineNumber: "asc" } },
        customer: { select: { id: true, name: true } },
        currency: true,
      },
    });

    await this.auditService.logUpdate("invoice", id, invoice, updated, organizationId);

    await eventBus.publish("invoice.voided", {
      invoiceId: id,
      invoiceNumber: updated.invoiceNumber,
      organizationId,
      reason,
    }, {
      userId,
      organizationId,
      correlationId: context.correlationId,
    });

    logger.info("Invoice voided", { invoiceId: id, organizationId, reason });

    return toInvoiceDTO(updated);
  }

  async cancel(
    organizationId: string,
    userId: string,
    id: string,
    reason: string
  ): Promise<InvoiceDTO> {
    const context = getRequestContext();
    const invoice = await this.repo.findByOrgAndIdOrThrow(organizationId, id);

    const cancellableStatuses = [
      InvoiceStatus.DRAFT,
      InvoiceStatus.PENDING_APPROVAL,
      InvoiceStatus.APPROVED,
      InvoiceStatus.POSTED,
      InvoiceStatus.PARTIALLY_PAID,
      InvoiceStatus.PAID,
    ];

    if (!cancellableStatuses.includes(invoice.status as InvoiceStatus)) {
      throw new BusinessRuleViolation(
        `Cannot cancel invoice in ${invoice.status} status.`
      );
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        status: InvoiceStatus.CANCELLED,
        cancelledBy: userId,
        cancelledAt: new Date(),
        cancelReason: reason,
        balanceDue: 0,
        updatedBy: userId,
      },
      include: {
        lineItems: { orderBy: { lineNumber: "asc" } },
        customer: { select: { id: true, name: true } },
        currency: true,
      },
    });

    await this.auditService.logUpdate("invoice", id, invoice, updated, organizationId);

    await eventBus.publish("invoice.cancelled", {
      invoiceId: id,
      invoiceNumber: updated.invoiceNumber,
      organizationId,
      reason,
    }, {
      userId,
      organizationId,
      correlationId: context.correlationId,
    });

    logger.info("Invoice cancelled", { invoiceId: id, organizationId, reason });

    return toInvoiceDTO(updated);
  }

  async findById(organizationId: string, id: string): Promise<InvoiceDTO> {
    const invoice = await this.repo.findByOrgAndIdOrThrow(organizationId, id);
    return toInvoiceDTO(invoice);
  }

  async findMany(
    organizationId: string,
    params: InvoiceQueryParams
  ) {
    return this.repo.findManyPaginated(organizationId, params as any);
  }

  async getOutstandingBalance(
    organizationId: string,
    customerId: string,
    currencyId: string
  ): Promise<number> {
    return this.repo.getOutstandingBalance(organizationId, customerId, currencyId);
  }

  async findOverdue(organizationId: string): Promise<InvoiceSummaryDTO[]> {
    const overdue = await this.repo.findOverdue(organizationId);
    return overdue.map((inv: any) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerId: inv.customerId,
      customerName: inv.customer?.name ?? "",
      invoiceDate: inv.invoiceDate instanceof Date ? inv.invoiceDate.toISOString().split("T")[0] : String(inv.invoiceDate),
      dueDate: inv.dueDate instanceof Date ? inv.dueDate.toISOString().split("T")[0] : String(inv.dueDate),
      status: inv.status as InvoiceStatus,
      totalAmount: Number(inv.totalAmount),
      balanceDue: Number(inv.balanceDue),
      currencyId: inv.currencyId,
      createdAt: inv.createdAt instanceof Date ? inv.createdAt.toISOString() : String(inv.createdAt),
    }));
  }

  async revertToDraft(
    organizationId: string,
    userId: string,
    id: string,
  ): Promise<InvoiceDTO> {
    return this.transitionStatus(organizationId, userId, id, InvoiceStatus.DRAFT);
  }

  private async transitionStatus(
    organizationId: string,
    userId: string,
    id: string,
    targetStatus: InvoiceStatus,
  ): Promise<InvoiceDTO> {
    const context = getRequestContext();
    const invoice = await this.repo.findByOrgAndIdOrThrow(organizationId, id);
    const currentStatus = invoice.status as InvoiceStatus;

    if (!isValidTransition(currentStatus, targetStatus)) {
      throw new BusinessRuleViolation(
        `Cannot transition invoice from ${currentStatus} to ${targetStatus}.`
      );
    }

    const updateData: any = {
      status: targetStatus,
      updatedBy: userId,
      updatedAt: new Date(),
    };

    if (targetStatus === InvoiceStatus.DRAFT) {
      updateData.approvedBy = null;
      updateData.approvedAt = null;
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: updateData,
      include: {
        lineItems: { orderBy: { lineNumber: "asc" } },
        customer: { select: { id: true, name: true } },
        currency: true,
      },
    });

    await this.auditService.logUpdate("invoice", id, invoice, updated, organizationId);

    await eventBus.publish(`invoice.status_changed`, {
      invoiceId: id,
      invoiceNumber: updated.invoiceNumber,
      organizationId,
      fromStatus: currentStatus,
      toStatus: targetStatus,
    }, {
      userId,
      organizationId,
      correlationId: context.correlationId,
    });

    logger.info("Invoice status changed", {
      invoiceId: id,
      from: currentStatus,
      to: targetStatus,
      organizationId,
    });

    return toInvoiceDTO(updated);
  }

  private async calculateTotals(
    lineItems: Array<{
      quantity: number;
      unitPrice: number;
      discountPercent?: number;
      taxRateId?: string | null;
    }>,
    discountPercent: number,
    discountType: string
  ): Promise<CalculatedTotals> {
    let subtotal = 0;
    let taxTotal = 0;

    for (const li of lineItems) {
      const lineSubtotal = multiply(li.quantity, li.unitPrice);
      subtotal = add(subtotal, lineSubtotal);

      if (li.taxRateId) {
        const taxRate = await prisma.taxRate.findUnique({
          where: { id: li.taxRateId },
        });
        if (taxRate) {
          const lineDiscount = li.discountPercent
            ? multiply(lineSubtotal, li.discountPercent / 100)
            : 0;
          const taxableAmount = subtract(lineSubtotal, lineDiscount);
          const lineTax = multiply(taxableAmount, Number(taxRate.rate));
          taxTotal = add(taxTotal, lineTax);
        }
      }
    }

    let discountAmount = 0;
    if (discountType === "PERCENTAGE") {
      discountAmount = multiply(subtotal, discountPercent / 100);
    } else {
      discountAmount = Math.min(discountPercent, subtotal);
    }

    const totalAmount = add(subtract(subtotal, discountAmount), taxTotal);

    return {
      subtotal: roundMoney(subtotal),
      discountAmount: roundMoney(discountAmount),
      taxTotal: roundMoney(taxTotal),
      totalAmount: roundMoney(totalAmount),
    };
  }

  private calculateLineItemTotals(
    quantity: number,
    unitPrice: number,
    discountPercent: number,
    taxRateId: string | null,
    taxRateValue?: number
  ): {
    lineTotal: number;
    discountAmount: number;
    taxAmount: number;
    totalAmount: number;
  } {
    const lineSubtotal = multiply(quantity, unitPrice);
    const discountAmount = multiply(lineSubtotal, discountPercent / 100);
    const lineTotal = roundMoney(subtract(lineSubtotal, discountAmount));

    let taxAmount = 0;
    if (taxRateId) {
      taxAmount = multiply(lineTotal, taxRateValue ?? 0);
    }

    const totalAmount = add(lineTotal, taxAmount);

    return {
      lineTotal,
      discountAmount: roundMoney(discountAmount),
      taxAmount: roundMoney(taxAmount),
      totalAmount: roundMoney(totalAmount),
    };
  }
}
