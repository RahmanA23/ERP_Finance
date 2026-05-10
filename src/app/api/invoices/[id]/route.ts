import { NextRequest } from "next/server";
import { InvoiceService } from "@/modules/invoices/invoice.service";
import { updateInvoiceSchema } from "@/modules/invoices/invoice.types";
import { requirePermission } from "@/server/auth/auth.guard";
import { apiSuccess, apiDeleted, apiError } from "@/lib/api/api-response";
import { setAuditContext } from "@/lib/audit";
import { setRequestContextValue } from "@/lib/logger/correlation";
import { ValidationError } from "@/lib/errors/app-error";
import { ZodError } from "zod";

const invoiceService = new InvoiceService();

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePermission("invoices:read");
    const { id } = await params;

    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const invoice = await invoiceService.findById(
      session.user.organizationId,
      id
    );

    return apiSuccess(invoice);
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePermission("invoices:update");
    const { id } = await params;

    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const body = await req.json();
    const input = updateInvoiceSchema.parse(body);

    const invoice = await invoiceService.update(
      session.user.organizationId,
      session.user.id,
      id,
      input
    );

    return apiSuccess(invoice);
  } catch (error) {
    if (error instanceof ZodError) {
      return apiError(new ValidationError(error.errors[0].message));
    }
    return apiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePermission("invoices:delete");
    const { id } = await params;

    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    await invoiceService.softDelete(
      session.user.organizationId,
      session.user.id,
      id
    );

    return apiDeleted();
  } catch (error) {
    return apiError(error);
  }
}
