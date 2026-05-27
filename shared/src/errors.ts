// =============================================================================
// errors.ts — Centralized Error Types
// =============================================================================
// WHY: Instead of throwing generic Error objects, we use typed errors so that
// error handlers can determine the correct HTTP/gRPC status code automatically.
//
// PRODUCTION USE CASE: In a real system, each error type maps to:
// - A specific HTTP status code (for REST responses)
// - A specific gRPC status code (for gRPC responses)
// - A specific log level (ValidationError = warn, InternalError = error)
// - A specific alert severity (InternalError triggers PagerDuty)
// =============================================================================

import { status as GrpcStatus } from "@grpc/grpc-js";

/**
 * Base application error with gRPC status code mapping.
 * All custom errors extend this class.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly grpcStatus: number;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number,
    grpcStatus: number,
    isOperational = true
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.grpcStatus = grpcStatus;
    // Operational errors are expected (validation, not found).
    // Non-operational errors are bugs (null pointer, etc.).
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 400 / INVALID_ARGUMENT — Request validation failed.
 * Example: missing required field, invalid format, out of range.
 */
export class ValidationError extends AppError {
  public readonly details: Record<string, string[]>;

  constructor(message: string, details: Record<string, string[]> = {}) {
    super(message, 400, GrpcStatus.INVALID_ARGUMENT);
    this.details = details;
  }
}

/**
 * 404 / NOT_FOUND — Requested resource does not exist.
 * Example: product ID not in inventory.
 */
export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(`${resource} '${id}' not found`, 404, GrpcStatus.NOT_FOUND);
  }
}

/**
 * 409 / FAILED_PRECONDITION — Business rule violation.
 * Example: insufficient stock to fulfill order.
 */
export class InsufficientStockError extends AppError {
  constructor(productId: string, requested: number, available: number) {
    super(
      `Insufficient stock for product '${productId}': requested ${requested}, available ${available}`,
      409,
      GrpcStatus.FAILED_PRECONDITION
    );
  }
}

/**
 * 503 / UNAVAILABLE — Downstream service is unavailable.
 * Example: inventory-service is down or unreachable.
 */
export class ServiceUnavailableError extends AppError {
  constructor(serviceName: string, cause?: string) {
    super(
      `Service '${serviceName}' is unavailable${cause ? `: ${cause}` : ""}`,
      503,
      GrpcStatus.UNAVAILABLE
    );
  }
}

/**
 * 504 / DEADLINE_EXCEEDED — Operation timed out.
 * Example: gRPC call to inventory-service exceeded deadline.
 */
export class DeadlineExceededError extends AppError {
  constructor(operation: string, deadlineMs: number) {
    super(
      `Operation '${operation}' exceeded deadline of ${deadlineMs}ms`,
      504,
      GrpcStatus.DEADLINE_EXCEEDED
    );
  }
}

/**
 * 500 / INTERNAL — Unexpected internal error (bug).
 * Non-operational: triggers alerts in production.
 */
export class InternalError extends AppError {
  constructor(message: string) {
    super(message, 500, GrpcStatus.INTERNAL, false);
  }
}
