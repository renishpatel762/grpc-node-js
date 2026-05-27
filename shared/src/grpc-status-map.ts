// =============================================================================
// grpc-status-map.ts — gRPC ↔ HTTP Status Code Mapping
// =============================================================================
// WHY: When order-service receives a gRPC error from inventory-service, it
// needs to translate that into an appropriate HTTP status code for the REST
// client. This mapping is based on the official gRPC status code spec:
// https://grpc.github.io/grpc/core/md_doc_statuscodes.html
//
// PRODUCTION USE CASE: API gateways (like Envoy, Kong) do this mapping
// automatically. We implement it manually to understand the concept.
// =============================================================================

import { status as GrpcStatus } from "@grpc/grpc-js";

/**
 * Maps gRPC status codes to HTTP status codes.
 * Based on: https://github.com/grpc/grpc/blob/master/doc/http-grpc-status-mapping.md
 */
const grpcToHttpMap: Record<number, number> = {
  [GrpcStatus.OK]: 200,
  [GrpcStatus.CANCELLED]: 499, // Client closed request
  [GrpcStatus.UNKNOWN]: 500,
  [GrpcStatus.INVALID_ARGUMENT]: 400,
  [GrpcStatus.DEADLINE_EXCEEDED]: 504,
  [GrpcStatus.NOT_FOUND]: 404,
  [GrpcStatus.ALREADY_EXISTS]: 409,
  [GrpcStatus.PERMISSION_DENIED]: 403,
  [GrpcStatus.RESOURCE_EXHAUSTED]: 429, // Rate limiting
  [GrpcStatus.FAILED_PRECONDITION]: 409,
  [GrpcStatus.ABORTED]: 409,
  [GrpcStatus.OUT_OF_RANGE]: 400,
  [GrpcStatus.UNIMPLEMENTED]: 501,
  [GrpcStatus.INTERNAL]: 500,
  [GrpcStatus.UNAVAILABLE]: 503,
  [GrpcStatus.DATA_LOSS]: 500,
  [GrpcStatus.UNAUTHENTICATED]: 401,
};

/**
 * Convert a gRPC status code to the corresponding HTTP status code.
 * Returns 500 if the gRPC status is unknown.
 */
export function grpcStatusToHttp(grpcStatusCode: number): number {
  return grpcToHttpMap[grpcStatusCode] ?? 500;
}

/**
 * Get a human-readable name for a gRPC status code.
 * Useful for logging and error messages.
 */
export function grpcStatusName(code: number): string {
  const names: Record<number, string> = {
    [GrpcStatus.OK]: "OK",
    [GrpcStatus.CANCELLED]: "CANCELLED",
    [GrpcStatus.UNKNOWN]: "UNKNOWN",
    [GrpcStatus.INVALID_ARGUMENT]: "INVALID_ARGUMENT",
    [GrpcStatus.DEADLINE_EXCEEDED]: "DEADLINE_EXCEEDED",
    [GrpcStatus.NOT_FOUND]: "NOT_FOUND",
    [GrpcStatus.ALREADY_EXISTS]: "ALREADY_EXISTS",
    [GrpcStatus.PERMISSION_DENIED]: "PERMISSION_DENIED",
    [GrpcStatus.RESOURCE_EXHAUSTED]: "RESOURCE_EXHAUSTED",
    [GrpcStatus.FAILED_PRECONDITION]: "FAILED_PRECONDITION",
    [GrpcStatus.ABORTED]: "ABORTED",
    [GrpcStatus.OUT_OF_RANGE]: "OUT_OF_RANGE",
    [GrpcStatus.UNIMPLEMENTED]: "UNIMPLEMENTED",
    [GrpcStatus.INTERNAL]: "INTERNAL",
    [GrpcStatus.UNAVAILABLE]: "UNAVAILABLE",
    [GrpcStatus.DATA_LOSS]: "DATA_LOSS",
    [GrpcStatus.UNAUTHENTICATED]: "UNAUTHENTICATED",
  };
  return names[code] ?? "UNKNOWN";
}
