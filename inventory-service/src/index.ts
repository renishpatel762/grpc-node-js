// =============================================================================
// index.ts — Inventory Service Entry Point
// =============================================================================
// WHY SEPARATE ENTRY POINT?
// This is the bootstrapping layer — it wires everything together:
// 1. Load environment variables
// 2. Validate configuration
// 3. Create the logger
// 4. Create and start the gRPC server
// 5. Set up graceful shutdown
//
// By keeping this separate from server.ts, we can:
// - Test the server without loading environment variables
// - Reuse the server creation in integration tests
// - Change the bootstrap process without touching business logic
// =============================================================================

import "dotenv/config"; // Load .env file BEFORE importing anything else
import { createLogger, loadInventoryServiceConfig } from "shared";
import {
  createGrpcServer,
  startGrpcServer,
  setupGracefulShutdown,
} from "./server.js";
import { inventoryStore } from "./store/inventory-store.js";

async function main(): Promise<void> {
  // -------------------------------------------------------------------------
  // Step 1: Load and validate configuration
  // -------------------------------------------------------------------------
  const config = loadInventoryServiceConfig();

  // -------------------------------------------------------------------------
  // Step 2: Create the logger
  // -------------------------------------------------------------------------
  const logger = createLogger("inventory-service", config.logLevel);

  logger.info(
    {
      env: config.nodeEnv,
      grpcHost: config.grpcHost,
      grpcPort: config.grpcPort,
    },
    "🏗️  Bootstrapping inventory-service"
  );

  // -------------------------------------------------------------------------
  // Step 3: Log initial inventory (useful for debugging)
  // -------------------------------------------------------------------------
  const products = inventoryStore.getAllProducts();
  logger.info(
    {
      productCount: products.length,
      products: products.map((p) => ({
        id: p.productId,
        name: p.name,
        stock: p.stock,
      })),
    },
    "📦 Inventory seeded"
  );

  // -------------------------------------------------------------------------
  // Step 4: Create and start the gRPC server
  // -------------------------------------------------------------------------
  const server = createGrpcServer(logger);
  await startGrpcServer(server, config.grpcHost, config.grpcPort, logger);

  // -------------------------------------------------------------------------
  // Step 5: Set up graceful shutdown
  // -------------------------------------------------------------------------
  setupGracefulShutdown(server, logger);

  logger.info("✅ Inventory service is ready to accept requests");
}

// Start the service
main().catch((error) => {
  console.error("💥 Fatal error during startup:", error);
  process.exit(1);
});
