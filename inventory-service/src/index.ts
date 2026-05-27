import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { INVENTORY_PROTO_PATH } from 'shared';
import { ProtoGrpcType } from 'shared';
import { config } from './config';
import { logger } from './logger';
import { inventoryServiceHandlers } from './service';

function main() {
  logger.info({ INVENTORY_PROTO_PATH }, 'Loading inventory proto definition...');

  // 1. Load the proto file
  const packageDefinition = protoLoader.loadSync(INVENTORY_PROTO_PATH, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
  });

  // 2. Cast the loaded definition to our generated ProtoGrpcType
  const proto = grpc.loadPackageDefinition(packageDefinition) as unknown as ProtoGrpcType;

  if (!proto.inventory || !proto.inventory.InventoryService) {
    logger.fatal('Failed to find inventory.InventoryService in the proto file');
    process.exit(1);
  }

  // 3. Initialize the gRPC Server
  const server = new grpc.Server();

  // 4. Register the Service implementation
  server.addService(
    proto.inventory.InventoryService.service,
    inventoryServiceHandlers
  );

  const bindAddress = `0.0.0.0:${config.PORT}`;
  
  // 5. Bind and start the server asynchronously
  server.bindAsync(
    bindAddress, 
    grpc.ServerCredentials.createInsecure(), 
    (error, port) => {
      if (error) {
        logger.fatal({ error }, '❌ Failed to bind gRPC server');
        process.exit(1);
      }
      
      logger.info(`🚀 gRPC Inventory Service listening on ${bindAddress}`);
    }
  );

  // 6. Graceful shutdown handler
  const handleShutdown = (signal: string) => {
    logger.warn(`Received ${signal}. Starting graceful shutdown of gRPC server...`);

    // tryShutdown stops the server from accepting new connections and waits for active calls to complete
    server.tryShutdown((err) => {
      if (err) {
        logger.error({ err }, 'Error occurred during graceful shutdown. Forcing close...');
        server.forceShutdown();
      }
      logger.info('gRPC server successfully closed. Exiting process.');
      process.exit(0);
    });

    // Set a fallback timeout to force shutdown if graceful shutdown hangs
    setTimeout(() => {
      logger.error('Graceful shutdown timed out. Forcing shutdown.');
      server.forceShutdown();
      process.exit(1);
    }, 5000).unref();
  };

  process.on('SIGINT', () => handleShutdown('SIGINT'));
  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
}

main();
