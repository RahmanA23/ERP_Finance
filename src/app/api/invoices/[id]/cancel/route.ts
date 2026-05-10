import { NextRequest } from "next/server";
import { InvoiceService } from "@/modules/invoices/invoice.service";
import { cancelInvoiceSchema } from "@/modules/invoices/invoice.types";
import { requirePermission } from "@/server/auth/auth.guard";
import { apiSuccess, apiError } from "@/lib/api/api-response";
import { setAuditContext } from "@/lib/audit";
import { setRequestContextValue } from "@/lib/logger/correlation";
import { ValidationError } from "@/lib/errors/app-error";
import { ZodError } from "zod";

const invoiceService = new InvoiceService();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePermission("invoices:cancel");
    const { id } = await params;

    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const body = await req.json();
    const { reason } = cancelInvoiceSchema.parse(body);

    const invoice = await invoiceService.cancel(
      session.user.organizationId,
      session.user.id,
      id,
      reason
    );

    return apiSuccess(invoice);
  } catch (error) {
    if (error instanceof ZodError) {
      return apiError(new ValidationError(error.errors[0].message));
    }
    return apiError(error);
  }
}
