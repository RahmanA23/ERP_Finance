// ============================================================================
// Standard API Response Helpers — Consistent success/error/paginated responses
// Architecture: "API response standard, success/error structure"
// ============================================================================

import { NextResponse } from "next/server";
import { toErrorResponse, getHttpStatus } from "@/lib/errors/error-handler";
import type { PaginationMeta, PaginatedResult } from "@/lib/validation/pagination";
import { getCorrelationId } from "@/lib/logger/correlation";

// --- Success Response ---
export interface ApiSuccessResponse<T = unknown> {
  success: true;
  data: T;
  meta?: PaginationMeta;
  correlationId: string;
}

// --- Error Response ---
export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  correlationId: string;
}

// --- API Response Union ---
export type ApiResponse<T = unknown> = ApiSuccessResponse<T> | ApiErrorResponse;

// --- Success ---
export function apiSuccess<T>(
  data: T,
  meta?: PaginationMeta,
  status: number = 200
): NextResponse<ApiSuccessResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      ...(meta ? { meta } : {}),
      correlationId: getCorrelationId(),
    } as ApiSuccessResponse<T>,
    { status }
  );
}

// --- Created ---
export function apiCreated<T>(data: T): NextResponse<ApiSuccessResponse<T>> {
  return apiSuccess(data, undefined, 201);
}

// --- Deleted (No Content) ---
export function apiDeleted(): NextResponse<null> {
  return new NextResponse(null, { status: 204 });
}

// --- Paginated ---
export function apiPaginated<T>(
  data: T[],
  meta: PaginationMeta
): NextResponse<ApiSuccessResponse<T[]>> {
  return apiSuccess(data, meta);
}

// --- Error ---
export function apiError(error: unknown): NextResponse<ApiErrorResponse> {
  const status = getHttpStatus(error);
  const errorResponse = toErrorResponse(error);

  return NextResponse.json(
    {
      success: false,
      error: errorResponse.error,
      correlationId: errorResponse.error.correlationId,
    } as ApiErrorResponse,
    { status }
  );
}

// --- Map PaginatedResult to API Response ---
export function apiFromPaginatedResult<T>(
  result: PaginatedResult<T>
): NextResponse<ApiSuccessResponse<T[]>> {
  return apiPaginated(result.data, result.meta);
}
