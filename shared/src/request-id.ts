// =============================================================================
// request-id.ts — Request ID Generation
// =============================================================================
// WHY: Every request that enters the system gets a unique ID. This ID is:
// 1. Passed to downstream services (via gRPC metadata or request fields)
// 2. Included in every log line
// 3. Returned to the client in response headers
//
// This enables DISTRIBUTED TRACING: when something fails, you can search
// for the request ID across all service logs to see the full journey.
//
// PRODUCTION USE CASE: In production, you'd use OpenTelemetry trace IDs
// instead of custom request IDs. But the concept is the same.
// =============================================================================

import { randomUUID } from "node:crypto";

/**
 * Generate a unique request ID using crypto.randomUUID().
 * UUID v4 provides 122 bits of entropy — collision probability is negligible.
 */
export function generateRequestId(): string {
  return randomUUID();
}
