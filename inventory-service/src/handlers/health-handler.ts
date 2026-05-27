// =============================================================================
// health-handler.ts — gRPC Health Check Handler
// =============================================================================
// WHY HEALTH CHECKS?
// - Kubernetes uses them to decide if a pod is ready to receive traffic
// - Load balancers use them to route traffic away from unhealthy instances
// - Monitoring systems use them to trigger alerts
//
// gRPC HEALTH PROTOCOL: There's an official spec (grpc.health.v1.Health)
// with SERVING, NOT_SERVING, UNKNOWN states. We implement a simplified
// version here for learning.
//
// In production, you'd use the official health check proto:
// https://github.com/grpc/grpc/blob/master/src/proto/grpc/health/v1/health.proto
// =============================================================================

import * as grpc from "@grpc/grpc-js";
import { inventoryStore } from "../store/inventory-store.js";

interface HealthCheckResponse {
  status: string;
  service: string;
  uptime: number;
  productCount: number;
  timestamp: string;
}

/**
 * Simple health check handler for the inventory service.
 * Returns service status and basic diagnostics.
 */
export function healthCheck(
  _call: grpc.ServerUnaryCall<Record<string, never>, HealthCheckResponse>,
  callback: (
    error: grpc.ServiceError | null,
    response?: HealthCheckResponse
  ) => void
): void {
  callback(null, {
    status: "SERVING",
    service: "inventory-service",
    uptime: process.uptime(),
    productCount: inventoryStore.getAllProducts().length,
    timestamp: new Date().toISOString(),
  });
}
