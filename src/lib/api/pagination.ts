// ============================================================================
// Pagination Request Parsing — Extract pagination params from requests
// ============================================================================

import { NextRequest } from "next/server";
import { config } from "@/config";

export interface ParsedPagination {
  page: number;
  pageSize: number;
  sortBy: string;
  sortDirection: "asc" | "desc";
  search?: string;
}

export function parsePaginationParams(
  request: NextRequest,
  defaultSortBy: string = "createdAt",
  defaultSortDirection: "asc" | "desc" = "desc"
): ParsedPagination {
  const { searchParams } = request.nextUrl;

  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const pageSize = Math.min(
    config.pagination.maxPageSize,
    Math.max(1, parseInt(searchParams.get("pageSize") ?? String(config.pagination.defaultPageSize), 10))
  );
  const sortBy = searchParams.get("sortBy") ?? defaultSortBy;
  const sortDirection = (searchParams.get("sortDirection") ?? defaultSortDirection) as "asc" | "desc";
  const search = searchParams.get("search") || undefined;

  return { page, pageSize, sortBy, sortDirection, search };
}
