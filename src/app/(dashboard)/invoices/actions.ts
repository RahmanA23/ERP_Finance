"use server";

import { revalidateTag } from "next/cache";
import { InvoiceService } from "@/modules/invoices/invoice.service";
import {
  createInvoiceSchema,
  updateInvoiceSchema,
  voidInvoiceSchema,
  cancelInvoiceSchema,
} from "@/modules/invoices/invoice.types";
import { requirePermission } from "@/server/auth/auth.guard";
import { setAuditContext } from "@/lib/audit";
import { setRequestContextValue } from "@/lib/logger/correlation";
import { ValidationError, AuthorizationError, AppError } from "@/lib/errors/app-error";
import { ZodError } from "zod";

const invoiceService = new InvoiceService();

export async function createInvoice(formData: FormData) {
  try {
    const session = await requirePermission("invoices:create");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const raw = JSON.parse(formData.get("data") as string);
    const input = createInvoiceSchema.parse(raw);

    const invoice = await invoiceService.create(
      session.user.organizationId,
      session.user.id,
      input
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false as const,
        error: { code: "VALIDATION_ERROR", message: error.errors[0].message },
      };
    }
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function updateInvoice(id: string, formData: FormData) {
  try {
    const session = await requirePermission("invoices:update");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const raw = JSON.parse(formData.get("data") as string);
    const input = updateInvoiceSchema.parse(raw);

    const invoice = await invoiceService.update(
      session.user.organizationId,
      session.user.id,
      id,
      input
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false as const,
        error: { code: "VALIDATION_ERROR", message: error.errors[0].message },
      };
    }
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function deleteInvoice(id: string) {
  try {
    const session = await requirePermission("invoices:delete");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    await invoiceService.softDelete(session.user.organizationId, session.user.id, id);

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function approveInvoice(id: string) {
  try {
    const session = await requirePermission("invoices:approve");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const invoice = await invoiceService.approve(
      session.user.organizationId,
      session.user.id,
      id
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function postInvoice(id: string) {
  try {
    const session = await requirePermission("invoices:post");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const invoice = await invoiceService.post(
      session.user.organizationId,
      session.user.id,
      id
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function voidInvoice(id: string, reason: string) {
  try {
    const session = await requirePermission("invoices:void");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const validated = voidInvoiceSchema.parse({ reason });

    const invoice = await invoiceService.void(
      session.user.organizationId,
      session.user.id,
      id,
      validated.reason
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false as const,
        error: { code: "VALIDATION_ERROR", message: error.errors[0].message },
      };
    }
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function cancelInvoice(id: string, reason: string) {
  try {
    const session = await requirePermission("invoices:cancel");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const validated = cancelInvoiceSchema.parse({ reason });

    const invoice = await invoiceService.cancel(
      session.user.organizationId,
      session.user.id,
      id,
      validated.reason
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false as const,
        error: { code: "VALIDATION_ERROR", message: error.errors[0].message },
      };
    }
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function submitForApproval(id: string) {
  try {
    const session = await requirePermission("invoices:update");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const invoice = await invoiceService.submitForApproval(
      session.user.organizationId,
      session.user.id,
      id
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}

export async function revertToDraft(id: string) {
  try {
    const session = await requirePermission("invoices:update");
    setAuditContext(session.user.id, session.user.organizationId);
    setRequestContextValue("userId", session.user.id);
    setRequestContextValue("organizationId", session.user.organizationId);

    const invoice = await invoiceService.revertToDraft(
      session.user.organizationId,
      session.user.id,
      id
    );

    revalidateTag(`invoices:${session.user.organizationId}`);

    return { success: true as const, data: invoice };
  } catch (error) {
    if (error instanceof AppError) {
      return { success: false as const, error: { code: error.code, message: error.message } };
    }
    return { success: false as const, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } };
  }
}
