// ============================================================================
// Queue Configuration — RabbitMQ queue setup for background jobs
// Architecture: "RabbitMQ Event Bus + DLQ"
// ============================================================================

import { config } from "@/config";

export const EXCHANGES = {
  DOMAIN_EVENTS: "domain-events",
  COMMANDS: "commands",
  DLX: "dlx",
} as const;

export const QUEUES = {
  // Accounting
  POST_JOURNAL: "accounting.journal.post",
  REVERSE_JOURNAL: "accounting.journal.reverse",

  // Notifications
  SEND_EMAIL: "notification.email.send",
  SEND_IN_APP: "notification.in_app.send",

  // Reporting
  GENERATE_REPORT: "reporting.report.generate",
  EXPORT_REPORT: "reporting.report.export",

  // Documents
  GENERATE_PDF: "documents.pdf.generate",

  // Reconciliation
  RUN_RECONCILIATION: "reconciliation.run",
  DETECT_ANOMALY: "reconciliation.anomaly.detect",

  // Audit
  PROCESS_AUDIT: "audit.process",

  // System
  HEALTH_CHECK: "system.health.check",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export interface QueueBinding {
  exchange: string;
  queue: string;
  routingKey: string;
  options?: {
    durable?: boolean;
    exclusive?: boolean;
    autoDelete?: boolean;
  };
  bindOptions?: {
    deadLetterExchange?: string;
    messageTtl?: number;
    maxRetries?: number;
  };
}

export const QUEUE_BINDINGS: QueueBinding[] = [
  // Accounting
  {
    exchange: EXCHANGES.COMMANDS,
    queue: QUEUES.POST_JOURNAL,
    routingKey: "accounting.journal.post",
    bindOptions: {
      deadLetterExchange: EXCHANGES.DLX,
      messageTtl: 30000,
      maxRetries: 5,
    },
  },
  {
    exchange: EXCHANGES.DOMAIN_EVENTS,
    queue: QUEUES.SEND_EMAIL,
    routingKey: "payment.allocated",
    bindOptions: { deadLetterExchange: EXCHANGES.DLX, messageTtl: 60000, maxRetries: 3 },
  },
  {
    exchange: EXCHANGES.DOMAIN_EVENTS,
    queue: QUEUES.SEND_EMAIL,
    routingKey: "invoice.sent",
    bindOptions: { deadLetterExchange: EXCHANGES.DLX, messageTtl: 60000, maxRetries: 3 },
  },
  {
    exchange: EXCHANGES.COMMANDS,
    queue: QUEUES.GENERATE_REPORT,
    routingKey: "reporting.report.generate",
    bindOptions: { deadLetterExchange: EXCHANGES.DLX, messageTtl: 300000, maxRetries: 3 },
  },
  {
    exchange: EXCHANGES.COMMANDS,
    queue: QUEUES.RUN_RECONCILIATION,
    routingKey: "reconciliation.run",
    bindOptions: { deadLetterExchange: EXCHANGES.DLX, messageTtl: 60000, maxRetries: 5 },
  },
  {
    exchange: EXCHANGES.COMMANDS,
    queue: QUEUES.GENERATE_PDF,
    routingKey: "documents.pdf.generate",
    bindOptions: { deadLetterExchange: EXCHANGES.DLX, messageTtl: 120000, maxRetries: 3 },
  },
];

export const RETRY_POLICY = {
  maxAttempts: config.queue.retryMaxAttempts,
  delaysMs: [1000, 5000, 30000, 120000, 300000],
  deadLetterExchange: EXCHANGES.DLX,
};

export function getRetryDelay(attempt: number): number {
  const delays = RETRY_POLICY.delaysMs;
  return delays[Math.min(attempt, delays.length - 1)];
}
