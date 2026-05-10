import { prisma } from "@/server/db/prisma";
import { BaseRepository } from "@/server/repositories/base.repository";
import type { QueryParams, PaginatedResult } from "@/lib/validation/pagination";
import { buildPaginationMeta, prismaPageParams } from "@/lib/validation/pagination";
import { NotFoundError, DuplicateResourceError } from "@/lib/errors/app-error";
import type { InvoiceStatus } from "./invoice.types";
import { Prisma } from "@prisma/client";

type PrismaInvoice = Prisma.InvoiceGetPayload<{
  include: {
    lineItems: true;
    customer: { select: { id: true; name: true } };
    currency: true;
  };
}>;

type PrismaTransaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const INVOICE_INCLUDE = {
  lineItems: { orderBy: { lineNumber: "asc" as const } },
  customer: { select: { id: true, name: true } },
  currency: true,
} as const;

const INVOICE_LIST_SELECT = {
  id: true,
  invoiceNumber: true,
  customerId: true,
  invoiceDate: true,
  dueDate: true,
  status: true,
  totalAmount: true,
  balanceDue: true,
  currencyId: true,
  createdAt: true,
  customer: { select: { name: true } },
} as const;

export class InvoiceRepository extends BaseRepository<any> {
  constructor() {
    super(prisma.invoice as any, "Invoice");
  }

  async findByIdWithItems(id: string): Promise<PrismaInvoice | null> {
    return prisma.invoice.findUnique({
      where: { id },
      include: INVOICE_INCLUDE,
    }) as Promise<PrismaInvoice | null>;
  }

  async findByIdWithItemsOrThrow(id: string): Promise<PrismaInvoice> {
    const invoice = await this.findByIdWithItems(id);
    if (!invoice) throw new NotFoundError("Invoice");
    return invoice;
  }

  async findByOrgAndId(organizationId: string, id: string): Promise<PrismaInvoice | null> {
    return prisma.invoice.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: INVOICE_INCLUDE,
    }) as Promise<PrismaInvoice | null>;
  }

  async findByOrgAndIdOrThrow(organizationId: string, id: string): Promise<PrismaInvoice> {
    const invoice = await this.findByOrgAndId(organizationId, id);
    if (!invoice) throw new NotFoundError("Invoice");
    return invoice;
  }

  async existsByInvoiceNumber(organizationId: string, invoiceNumber: string): Promise<boolean> {
    const count = await prisma.invoice.count({
      where: { organizationId, invoiceNumber, deletedAt: null },
    });
    return count > 0;
  }

  async findManyPaginated(
    organizationId: string,
    params: QueryParams & {
      status?: InvoiceStatus;
      customerId?: string;
      dateFrom?: string;
      dateTo?: string;
      dueDateFrom?: string;
      dueDateTo?: string;
      minAmount?: number;
      maxAmount?: number;
      isOverdue?: boolean;
      includeDeleted?: boolean;
    }
  ): Promise<PaginatedResult<any>> {
    const where: any = { organizationId };

    if (!params.includeDeleted) {
      where.deletedAt = null;
    }

    if (params.status) {
      where.status = params.status;
    }

    if (params.customerId) {
      where.customerId = params.customerId;
    }

    if (params.dateFrom || params.dateTo) {
      where.invoiceDate = {};
      if (params.dateFrom) where.invoiceDate.gte = new Date(params.dateFrom);
      if (params.dateTo) where.invoiceDate.lte = new Date(params.dateTo);
    }

    if (params.dueDateFrom || params.dueDateTo) {
      where.dueDate = {};
      if (params.dueDateFrom) where.dueDate.gte = new Date(params.dueDateFrom);
      if (params.dueDateTo) where.dueDate.lte = new Date(params.dueDateTo);
    }

    if (params.minAmount !== undefined || params.maxAmount !== undefined) {
      where.totalAmount = {};
      if (params.minAmount !== undefined) where.totalAmount.gte = params.minAmount;
      if (params.maxAmount !== undefined) where.totalAmount.lte = params.maxAmount;
    }

    if (params.isOverdue === true) {
      where.dueDate = { ...(where.dueDate || {}), lt: new Date() };
      where.status = { in: ["POSTED", "PARTIALLY_PAID"] };
    }

    if (params.search) {
      where.OR = [
        { invoiceNumber: { contains: params.search, mode: "insensitive" } },
        { customer: { name: { contains: params.search, mode: "insensitive" } } },
        { notes: { contains: params.search, mode: "insensitive" } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        select: INVOICE_LIST_SELECT,
        orderBy: { [params.sortBy || "createdAt"]: params.sortDirection || "desc" },
        ...prismaPageParams(params.page, params.pageSize),
      }),
    ]);

    return {
      data: data.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        customerId: inv.customerId,
        customerName: (inv as any).customer?.name ?? "",
        invoiceDate: inv.invoiceDate.toISOString().split("T")[0],
        dueDate: inv.dueDate.toISOString().split("T")[0],
        status: inv.status,
        totalAmount: Number(inv.totalAmount),
        balanceDue: Number(inv.balanceDue),
        currencyId: inv.currencyId,
        createdAt: inv.createdAt.toISOString(),
      })),
      meta: buildPaginationMeta(total, params.page, params.pageSize),
    };
  }

  async createWithItems(
    data: Prisma.InvoiceCreateInput,
    lineItems: Prisma.InvoiceLineItemCreateManyInvoiceInput[]
  ): Promise<PrismaInvoice> {
    return prisma.invoice.create({
      data: {
        ...data,
        lineItems: {
          createMany: { data: lineItems },
        },
      },
      include: INVOICE_INCLUDE,
    }) as Promise<PrismaInvoice>;
  }

  async updateWithItems(
    id: string,
    data: Prisma.InvoiceUpdateInput,
    lineItems?: Prisma.InvoiceLineItemCreateManyInvoiceInput[]
  ): Promise<PrismaInvoice> {
    const operations: any[] = [
      prisma.invoice.update({
        where: { id },
        data,
      }),
    ];

    if (lineItems) {
      operations.push(
        prisma.invoiceLineItem.deleteMany({ where: { invoiceId: id } }),
        prisma.invoiceLineItem.createMany({
          data: lineItems.map((li) => ({ ...li, invoiceId: id })),
        })
      );
    }

    const [updated] = await prisma.$transaction(operations);

    return this.findByIdWithItemsOrThrow(id);
  }

  async updateStatus(
    id: string,
    status: InvoiceStatus,
    userId: string
  ): Promise<void> {
    const updateData: any = {
      status,
      updatedBy: userId,
      updatedAt: new Date(),
    };

    await prisma.invoice.update({
      where: { id },
      data: updateData,
    });
  }

  async getNextInvoiceNumber(organizationId: string, tx?: PrismaTransaction): Promise<string> {
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;

    const execute = async (client: PrismaTransaction | typeof prisma) => {
      const counter = await client.invoiceNumberCounter.upsert({
        where: {
          organizationId_yearMonth: { organizationId, yearMonth },
        },
        create: {
          organizationId,
          yearMonth,
          lastSequence: 1,
        },
        update: {
          lastSequence: { increment: 1 },
        },
      });

      const seq = String(counter.lastSequence).padStart(5, "0");
      return `INV-${yearMonth}-${seq}`;
    };

    if (tx) {
      return execute(tx);
    }
    return execute(prisma);
  }

  async findOverdue(organizationId: string, asOf: Date = new Date()): Promise<any[]> {
    return prisma.invoice.findMany({
      where: {
        organizationId,
        deletedAt: null,
        dueDate: { lt: asOf },
        status: { in: ["POSTED", "PARTIALLY_PAID"] },
      },
      select: INVOICE_LIST_SELECT,
      orderBy: { dueDate: "asc" },
    }) as Promise<any[]>;
  }

  async findCustomerInvoices(
    organizationId: string,
    customerId: string,
    statuses?: InvoiceStatus[]
  ): Promise<any[]> {
    const where: any = {
      organizationId,
      customerId,
      deletedAt: null,
    };
    if (statuses && statuses.length > 0) {
      where.status = { in: statuses };
    }

    return prisma.invoice.findMany({
      where,
      select: INVOICE_LIST_SELECT,
      orderBy: { createdAt: "desc" },
    }) as Promise<any[]>;
  }

  async getOutstandingBalance(
    organizationId: string,
    customerId: string,
    currencyId: string
  ): Promise<number> {
    const result = await prisma.invoice.aggregate({
      where: {
        organizationId,
        customerId,
        currencyId,
        deletedAt: null,
        status: { in: ["POSTED", "PARTIALLY_PAID"] },
      },
      _sum: { balanceDue: true },
    });

    return Number(result._sum.balanceDue ?? 0);
  }
}
