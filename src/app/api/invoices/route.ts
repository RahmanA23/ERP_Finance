import { NextRequest } from "next/server";
import { InvoiceService } from "@/modules/invoices/invoice.service";
import { createInvoiceSchema, invoiceQuerySchema } from "@/modules/invoices/invoice.types";
import { requirePermission } from "@/server/auth/auth.guard";
import { apiSuccess, apiCreated, apiError } from "@/lib/api/api-response";
import { parsePaginationParams } from "@/lib/api/pagination";
import { setAuditContext } from "@/lib/audit";
import { setRequestContextValue } from "@/lib/logger/correlation";
import { ValidationError } from "@/lib/errors/app-error";
import { ZodError } from "zod";

const invoiceService = new InvoiceService();

export async function GET(req: NextRequest) {
  try {
    const session = await requirePermission("invoices:read");

    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const pagination = parsePaginationParams(req, "createdAt", "desc");
    const searchParams = Object.fromEntries(req.nextUrl.searchParams.entries());

    const queryParams = invoiceQuerySchema.parse({
      ...pagination,
      ...searchParams,
      status: searchParams.status ?? undefined,
      customerId: searchParams.customerId ?? undefined,
      dateFrom: searchParams.dateFrom ?? undefined,
      dateTo: searchParams.dateTo ?? undefined,
      dueDateFrom: searchParams.dueDateFrom ?? undefined,
      dueDateTo: searchParams.dueDateTo ?? undefined,
      minAmount: searchParams.minAmount ? Number(searchParams.minAmount) : undefined,
      maxAmount: searchParams.maxAmount ? Number(searchParams.maxAmount) : undefined,
      isOverdue: searchParams.isOverdue === "true" ? true : undefined,
      includeDeleted: searchParams.includeDeleted === "true",
    });

    const result = await invoiceService.findMany(
      session.user.organizationId,
      queryParams
    );

    return apiSuccess(result.data, result.meta);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requirePermission("invoices:create");

    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const body = await req.json();
    const input = createInvoiceSchema.parse(body);

    const invoice = await invoiceService.create(
      session.user.organizationId,
      session.user.id,
      input
    );

    return apiCreated(invoice);
  } catch (error) {
    if (error instanceof ZodError) {
      return apiError(new ValidationError(error.errors[0].message));
    }
    return apiError(error);
  }
}
