// ============================================================================
// Structured Logger — JSON-formatted, correlation ID aware
// Architecture: "structured logging, correlation IDs, tracing strategy"
// ============================================================================

import { config } from "@/config";

export type LogLevel = "debug" | "info" | "warn" | "error";

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export interface LogContext {
  correlationId?: string;
  userId?: string;
  organizationId?: string;
  resource?: string;
  action?: string;
  durationMs?: number;
  [key: string]: unknown;
}

function getCurrentLevel(): number {
  return LOG_LEVELS[config.monitoring.logLevel as LogLevel] ?? LOG_LEVELS.info;
}

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVELS[level] >= getCurrentLevel();
}

function sanitize(data: Record<string, unknown>): Record<string, unknown> {
  const sensitiveKeys = ["password", "passwordHash", "secret", "token", "authorization", "cookie"];
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (sensitiveKeys.some((k) => key.toLowerCase().includes(k))) {
      result[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      result[key] = sanitize(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function baseLog(level: LogLevel, message: string, context?: LogContext, error?: Error): void {
  if (!shouldLog(level)) return;

  const entry: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    message,
    environment: config.nodeEnv,
    ...(context ? sanitize(context) : {}),
  };

  if (error) {
    entry.error = {
      name: error.name,
      message: error.message,
      stack: config.isDev ? error.stack : undefined,
    };
  }

  const output = JSON.stringify(entry);

  switch (level) {
    case "error":
      console.error(output);
      break;
    case "warn":
      console.warn(output);
      break;
    case "debug":
      console.debug(output);
      break;
    default:
      console.log(output);
  }
}

export const logger = {
  debug(message: string, context?: LogContext): void {
    baseLog("debug", message, context);
  },

  info(message: string, context?: LogContext): void {
    baseLog("info", message, context);
  },

  warn(message: string, context?: LogContext): void {
    baseLog("warn", message, context);
  },

  error(message: string, error?: Error, context?: LogContext): void {
    baseLog("error", message, context, error);
  },
};
