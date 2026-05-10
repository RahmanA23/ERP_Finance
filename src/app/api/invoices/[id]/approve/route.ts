import { NextRequest } from "next/server";
import { InvoiceService } from "@/modules/invoices/invoice.service";
import { requirePermission } from "@/server/auth/auth.guard";
import { apiSuccess, apiError } from "@/lib/api/api-response";
import { setAuditContext } from "@/lib/audit";
import { setRequestContextValue } from "@/lib/logger/correlation";

const invoiceService = new InvoiceService();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePermission("invoices:approve");
    const { id } = await params;

    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const invoice = await invoiceService.approve(
      session.user.organizationId,
      session.user.id,
      id
    );

    return apiSuccess(invoice);
  } catch (error) {
    return apiError(error);
  }
}
