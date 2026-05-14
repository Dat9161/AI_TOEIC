import { v4 as uuidv4 } from 'uuid';

export interface SuccessResponse<T = unknown> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
  };
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T = unknown> {
  success: true;
  data: T[];
  pagination: PaginationMeta;
  meta: {
    requestId: string;
    timestamp: string;
  };
}

export function buildPaginatedResponse<T>(
  data: T[],
  pagination: PaginationMeta,
): PaginatedResponse<T> {
  return {
    success: true,
    data,
    pagination,
    meta: {
      requestId: uuidv4(),
      timestamp: new Date().toISOString(),
    },
  };
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };
  meta: {
    requestId: string;
    timestamp: string;
  };
}

export function buildSuccessResponse<T>(data: T): SuccessResponse<T> {
  return {
    success: true,
    data,
    meta: {
      requestId: uuidv4(),
      timestamp: new Date().toISOString(),
    },
  };
}

export function buildErrorResponse(
  code: string,
  message: string,
  details?: unknown[],
): ErrorResponse {
  return {
    success: false,
    error: {
      code,
      message,
      details: details ?? [],
    },
    meta: {
      requestId: uuidv4(),
      timestamp: new Date().toISOString(),
    },
  };
}
