import "dotenv/config";
import { createLogger, loadOrderServiceConfig } from "shared";
import { InventoryGrpcClient } from "./grpc-client/inventory-client.js";
import { OrderService } from "./services/order-service.js";
import { buildApp } from "./app.js";

async function main(): Promise<void> {
  // Step 1: Load config
  const config = loadOrderServiceConfig();

  // Step 2: Create logger
  const logger = createLogger("order-service", config.logLevel);

  logger.info(
    {
      env: config.nodeEnv,
      port: config.port,
      grpcTarget: config.grpcInventoryAddress,
    },
    "Bootstrapping order-service"
  );

  // Step 3: Create gRPC client for inventory-service
  const inventoryClient = new InventoryGrpcClient(
    config.grpcInventoryAddress,
    logger,
    config.grpcDeadlineMs,
    config.grpcMaxRetries
  );

  // Step 4: Create order service (business logic)
  const orderService = new OrderService(inventoryClient, logger);

  // Step 5: Build and start Fastify
  const app = buildApp(orderService, logger);

  try {
    await app.listen({ port: config.port, host: config.host });
    logger.info(
      { address: `http://${config.host}:${config.port}` },
      "Fastify server listening"
    );
  } catch (error) {
    logger.fatal({ error }, "Failed to start server");
    process.exit(1);
  }

  // Step 6: Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Graceful shutdown initiated");
    try {
      await app.close();
      inventoryClient.close();
      logger.info("Order service shut down gracefully");
      process.exit(0);
    } catch (error) {
      logger.error({ error }, "Error during shutdown");
      process.exit(1);
    }
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((error) => {
  console.error("Fatal error during startup:", error);
  process.exit(1);
});
