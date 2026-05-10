// ============================================================================
// Base Error Classes — Domain-driven error hierarchy
// Architecture: "A Result<T, E> pattern is used throughout the service layer"
// ============================================================================

export abstract class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    statusCode: number = 500,
    isOperational: boolean = true,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

// --- 400 Bad Request ---
export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("VALIDATION_ERROR", message, 400, true, details);
  }
}

export class BusinessRuleViolation extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("BUSINESS_RULE_VIOLATION", message, 400, true, details);
  }
}

export class DuplicateResourceError extends AppError {
  constructor(resource: string, identifier: string) {
    super("DUPLICATE_RESOURCE", `${resource} '${identifier}' already exists.`, 409, true);
  }
}

export class InsufficientCreditError extends AppError {
  constructor(message: string = "Insufficient credit balance.") {
    super("INSUFFICIENT_CREDIT", message, 400, true);
  }
}

// --- 401 Unauthorized ---
export class AuthenticationError extends AppError {
  constructor(message: string = "Authentication required.") {
    super("UNAUTHORIZED", message, 401, true);
  }
}

// --- 403 Forbidden ---
export class AuthorizationError extends AppError {
  constructor(message: string = "Insufficient permissions.") {
    super("FORBIDDEN", message, 403, true);
  }
}

// --- 404 Not Found ---
export class NotFoundError extends AppError {
  constructor(resource: string = "Resource") {
    super("NOT_FOUND", `${resource} not found.`, 404, true);
  }
}

// --- 409 Conflict ---
export class OptimisticLockError extends AppError {
  constructor(entity: string = "Resource") {
    super("OPTIMISTIC_LOCK", `${entity} was modified by another user. Refresh and retry.`, 409, true);
  }
}

export class ConcurrentModificationError extends AppError {
  constructor(message: string = "Concurrent modification detected. Please retry.") {
    super("CONCURRENT_MODIFICATION", message, 409, true);
  }
}

// --- 422 Unprocessable Entity ---
export class UnprocessableEntityError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("UNPROCESSABLE_ENTITY", message, 422, true, details);
  }
}

// --- 429 Too Many Requests ---
export class RateLimitError extends AppError {
  constructor(retryAfterMs: number = 900000) {
    super("RATE_LIMITED", "Too many requests. Please try again later.", 429, true, {
      retryAfterMs,
    });
  }
}

// --- Financial Domain Errors ---
export class UnbalancedJournalError extends AppError {
  constructor(debits: string, credits: string) {
    super(
      "UNBALANCED_JOURNAL",
      `Journal entry is unbalanced. Debits: ${debits}, Credits: ${credits}.`,
      422,
      true
    );
  }
}

export class PeriodClosedError extends AppError {
  constructor(periodName: string) {
    super("PERIOD_CLOSED", `Fiscal period '${periodName}' is closed for postings.`, 422, true);
  }
}

export class DuplicatePaymentError extends AppError {
  constructor() {
    super("DUPLICATE_PAYMENT", "This payment appears to be a duplicate.", 409, true);
  }
}

export class OverpaymentLimitError extends AppError {
  constructor() {
    super("OVERPAYMENT_LIMIT", "Payment exceeds the maximum allowed overpayment threshold.", 400, true);
  }
}

// --- 500 Internal ---
export class InternalError extends AppError {
  constructor(message: string = "An unexpected error occurred.") {
    super("INTERNAL_ERROR", message, 500, false);
  }
}
