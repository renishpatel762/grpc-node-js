import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { INVENTORY_PROTO_PATH, ProtoGrpcType } from 'shared';
import { config } from './config';
import { logger } from './logger';
import { CheckAndReserveStockResponse } from 'shared/src/generated/inventory/CheckAndReserveStockResponse';

logger.info({ INVENTORY_PROTO_PATH, url: config.INVENTORY_SERVICE_URL }, 'Initializing gRPC inventory client...');

const packageDefinition = protoLoader.loadSync(INVENTORY_PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const proto = grpc.loadPackageDefinition(packageDefinition) as unknown as ProtoGrpcType;

if (!proto.inventory || !proto.inventory.InventoryService) {
  logger.fatal('Failed to load InventoryService definition in client');
  process.exit(1);
}

// Create connection to the inventory gRPC service.
// credentials.createInsecure() is suitable for local/private VPC setups without SSL/TLS certificates.
export const inventoryClient = new proto.inventory.InventoryService(
  config.INVENTORY_SERVICE_URL,
  grpc.credentials.createInsecure()
);

/**
 * gRPC Request Wrapper with Deadlines, Correlation Metadata, and Retries.
 * 
 * Production Rationale:
 * 1. Deadlines: Forces the request to terminate if the inventory service takes too long, 
 *    preventing resources (threads/memory/connections) from blocking indefinitely.
 * 2. Metadata propagation: Passes the 'x-request-id' so logs can be correlated across services.
 * 3. Retries: Automatically recovers from temporary network drops or service restarts
 *    if they fail with a transient status (like UNAVAILABLE).
 */
export async function checkAndReserveStock(
  productId: string,
  quantity: number,
  orderId: string,
  requestId: string,
  retriesLeft = 3,
  delayMs = 200
): Promise<CheckAndReserveStockResponse> {
  const metadata = new grpc.Metadata();
  metadata.set('x-request-id', requestId);

  // Set absolute deadline (e.g. 1.5 seconds from now)
  const deadline = new Date(Date.now() + 1500);

  return new Promise<CheckAndReserveStockResponse>((resolve, reject) => {
    logger.debug(
      { productId, quantity, orderId, requestId, retriesLeft },
      'Sending CheckAndReserveStock RPC to Inventory Service'
    );

    inventoryClient.CheckAndReserveStock(
      { productId, quantity, orderId },
      metadata,
      { deadline },
      async (error, response) => {
        if (error) {
          logger.warn(
            { code: error.code, details: error.message, productId, orderId, retriesLeft },
            'CheckAndReserveStock RPC failed'
          );

          // Retry only on transient network-related status codes
          const isTransientError = error.code === grpc.status.UNAVAILABLE;
          if (isTransientError && retriesLeft > 0) {
            logger.info(
              { delayMs, code: error.code }, 
              `Transient connection error. Retrying RPC in ${delayMs}ms...`
            );
            await new Promise((res) => setTimeout(res, delayMs));
            
            // Retry with exponential backoff (multiply delay by 2)
            return resolve(
              checkAndReserveStock(
                productId,
                quantity,
                orderId,
                requestId,
                retriesLeft - 1,
                delayMs * 2
              )
            );
          }

          // Otherwise reject immediately for non-retryable errors (e.g. NOT_FOUND, INVALID_ARGUMENT)
          return reject(error);
        }

        if (!response) {
          return reject(new Error('Received empty response payload from inventory service.'));
        }

        resolve(response);
      }
    );
  });
}
