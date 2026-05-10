// ============================================================================
// Centralized Error Handler — Maps domain errors to API responses
// Handles: AppError, Prisma errors, Zod errors, unexpected errors
// ============================================================================

import { AppError, ValidationError, InternalError } from "./app-error";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { logger } from "@/lib/logger/logger";
import { getCorrelationId } from "@/lib/logger/correlation";

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    correlationId: string;
  };
}

function getCorrelationIdSafe(): string {
  try {
    return getCorrelationId();
  } catch {
    return "unknown";
  }
}

export function handlePrismaError(error: Prisma.PrismaClientKnownRequestError): AppError {
  switch (error.code) {
    case "P2002":
      return new ValidationError("A record with this identifier already exists.", {
        fields: error.meta?.target,
      });
    case "P2025":
      return new ValidationError("Record not found.");
    case "P2003":
      return new ValidationError("Referenced record does not exist.", {
        field: error.meta?.field_name,
      });
    case "P2014":
      return new ValidationError("Required relation violation.");
    case "P2034":
      return new ValidationError("Transaction conflict. Please retry.");
    default:
      return new InternalError(`Database error: ${error.message}`);
  }
}

export function handleZodError(error: ZodError): ValidationError {
  const details = error.errors.map((e) => ({
    path: e.path.join("."),
    message: e.message,
    code: e.code,
  }));
  return new ValidationError("Validation failed.", { fields: details });
}

export function toErrorResponse(error: unknown): ErrorResponse {
  const correlationId = getCorrelationIdSafe();

  // Known application errors
  if (error instanceof AppError) {
    if (!error.isOperational) {
      logger.error("Non-operational error", error, { correlationId });
    }
    return {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
        correlationId,
      },
    };
  }

  // Zod validation errors
  if (error instanceof ZodError) {
    const appError = handleZodError(error);
    return {
      success: false,
      error: {
        code: appError.code,
        message: appError.message,
        details: appError.details,
        correlationId,
      },
    };
  }

  // Prisma known errors
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const appError = handlePrismaError(error);
    return {
      success: false,
      error: {
        code: appError.code,
        message: appError.message,
        details: appError.details,
        correlationId,
      },
    };
  }

  // Prisma validation errors
  if (error instanceof Prisma.PrismaClientValidationError) {
    return {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid data format.",
        correlationId,
      },
    };
  }

  // Unknown errors
  logger.error("Unhandled error", error instanceof Error ? error : new Error(String(error)), {
    correlationId,
  });

  return {
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
      correlationId,
    },
  };
}

export function getHttpStatus(error: unknown): number {
  if (error instanceof AppError) return error.statusCode;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002": return 409;
      case "P2025": return 404;
      default: return 500;
    }
  }
  if (error instanceof ZodError) return 400;
  return 500;
}
