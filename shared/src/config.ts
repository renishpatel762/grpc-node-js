// =============================================================================
// config.ts — Environment-Based Configuration with Validation
// =============================================================================
// WHY: In production, services are configured via environment variables (not
// hardcoded values). This module:
// 1. Reads env vars at startup
// 2. Validates them with Zod (fail-fast if config is wrong)
// 3. Provides typed config objects to the rest of the app
//
// PRODUCTION USE CASE: In Kubernetes, env vars come from ConfigMaps and Secrets.
// In AWS ECS, they come from Parameter Store or Secrets Manager.
// =============================================================================

import { z } from "zod";

// ---------------------------------------------------------------------------
// Schema: Order Service Config
// ---------------------------------------------------------------------------
const OrderServiceConfigSchema = z.object({
  port: z.coerce.number().int().positive().default(3000),
  host: z.string().default("0.0.0.0"),
  grpcInventoryAddress: z.string().default("localhost:50051"),
  logLevel: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),
  grpcDeadlineMs: z.coerce.number().int().positive().default(5000),
  grpcMaxRetries: z.coerce.number().int().min(0).max(10).default(3),
  nodeEnv: z
    .enum(["development", "production", "test"])
    .default("development"),
});

// ---------------------------------------------------------------------------
// Schema: Inventory Service Config
// ---------------------------------------------------------------------------
const InventoryServiceConfigSchema = z.object({
  grpcPort: z.coerce.number().int().positive().default(50051),
  grpcHost: z.string().default("0.0.0.0"),
  logLevel: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),
  nodeEnv: z
    .enum(["development", "production", "test"])
    .default("development"),
});

// ---------------------------------------------------------------------------
// Types inferred from schemas — no manual type definitions needed!
// ---------------------------------------------------------------------------
export type OrderServiceConfig = z.infer<typeof OrderServiceConfigSchema>;
export type InventoryServiceConfig = z.infer<typeof InventoryServiceConfigSchema>;

// ---------------------------------------------------------------------------
// Config Loaders
// ---------------------------------------------------------------------------

/**
 * Load and validate order-service configuration from environment variables.
 * Throws a detailed error if any value is invalid.
 */
export function loadOrderServiceConfig(): OrderServiceConfig {
  const result = OrderServiceConfigSchema.safeParse({
    port: process.env.ORDER_SERVICE_PORT,
    host: process.env.ORDER_SERVICE_HOST,
    grpcInventoryAddress: process.env.GRPC_INVENTORY_ADDRESS,
    logLevel: process.env.LOG_LEVEL,
    grpcDeadlineMs: process.env.GRPC_DEADLINE_MS,
    grpcMaxRetries: process.env.GRPC_MAX_RETRIES,
    nodeEnv: process.env.NODE_ENV,
  });

  if (!result.success) {
    const errors = result.error.flatten().fieldErrors;
    throw new Error(
      `❌ Invalid order-service configuration:\n${JSON.stringify(errors, null, 2)}`
    );
  }

  return result.data;
}

/**
 * Load and validate inventory-service configuration from environment variables.
 */
export function loadInventoryServiceConfig(): InventoryServiceConfig {
  const result = InventoryServiceConfigSchema.safeParse({
    grpcPort: process.env.INVENTORY_GRPC_PORT,
    grpcHost: process.env.INVENTORY_GRPC_HOST,
    logLevel: process.env.LOG_LEVEL,
    nodeEnv: process.env.NODE_ENV,
  });

  if (!result.success) {
    const errors = result.error.flatten().fieldErrors;
    throw new Error(
      `❌ Invalid inventory-service configuration:\n${JSON.stringify(errors, null, 2)}`
    );
  }

  return result.data;
}
