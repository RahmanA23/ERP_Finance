import { eventBus } from "@/lib/events/event-bus";
import { logger } from "@/lib/logger/logger";

export function registerInvoiceEventHandlers(): void {
  eventBus.subscribe("invoice.created", async (event) => {
    logger.info("Invoice created event received", {
      invoiceId: event.data.invoiceId,
      invoiceNumber: event.data.invoiceNumber,
      correlationId: event.metadata.correlationId,
    });
  });

  eventBus.subscribe("invoice.updated", async (event) => {
    logger.info("Invoice updated event received", {
      invoiceId: event.data.invoiceId,
      correlationId: event.metadata.correlationId,
    });
  });

  eventBus.subscribe("invoice.approved", async (event) => {
    logger.info("Invoice approved event received", {
      invoiceId: event.data.invoiceId,
      invoiceNumber: event.data.invoiceNumber,
      totalAmount: event.data.totalAmount,
      correlationId: event.metadata.correlationId,
    });
  });

  eventBus.subscribe("invoice.posted", async (event) => {
    logger.info("Invoice posted event received", {
      invoiceId: event.data.invoiceId,
      invoiceNumber: event.data.invoiceNumber,
      totalAmount: event.data.totalAmount,
      correlationId: event.metadata.correlationId,
    });
  });

  eventBus.subscribe("invoice.voided", async (event) => {
    logger.info("Invoice voided event received", {
      invoiceId: event.data.invoiceId,
      reason: event.data.reason,
      correlationId: event.metadata.correlationId,
    });
  });

  eventBus.subscribe("invoice.cancelled", async (event) => {
    logger.info("Invoice cancelled event received", {
      invoiceId: event.data.invoiceId,
      reason: event.data.reason,
      correlationId: event.metadata.correlationId,
    });
  });

  eventBus.subscribe("invoice.status_changed", async (event) => {
    logger.info("Invoice status changed event received", {
      invoiceId: event.data.invoiceId,
      fromStatus: event.data.fromStatus,
      toStatus: event.data.toStatus,
      correlationId: event.metadata.correlationId,
    });
  });
}
