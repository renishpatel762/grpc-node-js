// =============================================================================
// server.ts — gRPC Server Setup with Graceful Shutdown
// =============================================================================
// WHY SEPARATE FROM INDEX?
// - index.ts: Bootstraps the application (config, logging, startup)
// - server.ts: Manages the gRPC server lifecycle (create, start, stop)
//
// This separation makes testing easier — you can import the server without
// triggering the full bootstrap process.
//
// GRACEFUL SHUTDOWN:
// When a service is being restarted (deploy, scaling), it must:
// 1. Stop accepting NEW requests
// 2. Finish processing IN-FLIGHT requests
// 3. Clean up resources (DB connections, etc.)
// 4. Exit the process
//
// Without graceful shutdown, in-flight requests get dropped → errors for users.
// In Kubernetes, SIGTERM is sent during pod termination.
// =============================================================================

import * as grpc from "@grpc/grpc-js";
import { loadProto } from "./proto-loader.js";
import { checkAndReserveStock } from "./handlers/inventory-handler.js";
import type { Logger } from "shared";

// How long to wait for in-flight requests before force-killing
const SHUTDOWN_TIMEOUT_MS = 10_000;

/**
 * Create and configure the gRPC server.
 * Returns the server instance (not yet started).
 */
export function createGrpcServer(logger: Logger): grpc.Server {
  // -------------------------------------------------------------------------
  // Step 1: Load the proto definition
  // -------------------------------------------------------------------------
  const proto = loadProto("inventory.proto");

  // Access the InventoryService from the loaded package
  // The package name in the .proto file determines the path here
  const inventoryPackage = proto.inventory as Record<string, unknown>;
  const InventoryService = inventoryPackage.InventoryService as grpc.ServiceClientConstructor;

  // -------------------------------------------------------------------------
  // Step 2: Create the gRPC server
  // -------------------------------------------------------------------------
  const server = new grpc.Server({
    // Max message sizes (default is 4MB — adjust for your use case)
    "grpc.max_receive_message_length": 4 * 1024 * 1024,
    "grpc.max_send_message_length": 4 * 1024 * 1024,
  });

  // -------------------------------------------------------------------------
  // Step 3: Register service handlers
  // -------------------------------------------------------------------------
  // addService() binds our handler functions to the proto-defined RPCs.
  // The keys must match the RPC names defined in the .proto file.
  // -------------------------------------------------------------------------
  server.addService(InventoryService.service, {
    CheckAndReserveStock: checkAndReserveStock,
  });

  logger.info("📋 Registered InventoryService with CheckAndReserveStock RPC");

  return server;
}

/**
 * Start the gRPC server on the specified host and port.
 */
export function startGrpcServer(
  server: grpc.Server,
  host: string,
  port: number,
  logger: Logger
): Promise<void> {
  return new Promise((resolve, reject) => {
    const address = `${host}:${port}`;

    server.bindAsync(
      address,
      // InsecureServerCredentials: No TLS (fine for learning/local dev)
      // PRODUCTION: Use grpc.ServerCredentials.createSsl() with certificates
      grpc.ServerCredentials.createInsecure(),
      (error, boundPort) => {
        if (error) {
          logger.error({ error: error.message }, "❌ Failed to bind gRPC server");
          reject(error);
          return;
        }

        logger.info(
          { address: `${host}:${boundPort}` },
          "🚀 gRPC server listening"
        );
        resolve();
      }
    );
  });
}

/**
 * Gracefully shut down the gRPC server.
 *
 * FLOW:
 * 1. tryShutdown() — stops accepting new calls, waits for existing ones
 * 2. If tryShutdown hangs → forceShutdown() after timeout
 * 3. Process exits cleanly
 */
export function setupGracefulShutdown(
  server: grpc.Server,
  logger: Logger
): void {
  let isShuttingDown = false;

  const shutdown = (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info({ signal }, "🔄 Graceful shutdown initiated");

    // Safety timeout: force-kill if graceful shutdown takes too long
    const forceShutdownTimer = setTimeout(() => {
      logger.error("⚠️ Graceful shutdown timed out, forcing shutdown");
      server.forceShutdown();
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);

    // Don't let the timer prevent process exit
    forceShutdownTimer.unref();

    // tryShutdown: Finish in-flight requests, then shut down
    server.tryShutdown((error) => {
      clearTimeout(forceShutdownTimer);

      if (error) {
        logger.error({ error: error.message }, "❌ Error during shutdown");
        process.exit(1);
      }

      logger.info("✅ gRPC server shut down gracefully");
      process.exit(0);
    });
  };

  // Listen for termination signals
  // SIGTERM: Sent by Kubernetes, Docker, systemd during shutdown
  // SIGINT: Sent when you press Ctrl+C in the terminal
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}
