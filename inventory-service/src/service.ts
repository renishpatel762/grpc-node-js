import * as grpc from '@grpc/grpc-js';
import { InventoryServiceHandlers } from 'shared';
import { CheckAndReserveStockRequest__Output } from 'shared/src/generated/inventory/CheckAndReserveStockRequest';
import { CheckAndReserveStockResponse } from 'shared/src/generated/inventory/CheckAndReserveStockResponse';
import { inventoryRepository } from './repository';
import { logger } from './logger';

/**
 * Service handlers implementing the gRPC Inventory Service.
 * 
 * Production Rationale for gRPC Status Codes:
 * Using standardized gRPC status codes (like INVALID_ARGUMENT, NOT_FOUND, FAILED_PRECONDITION) 
 * instead of arbitrary JSON error responses allows client services (like our Order Service) 
 * to handle errors in a uniform and protocol-native manner.
 */
export const inventoryServiceHandlers: InventoryServiceHandlers = {
  CheckAndReserveStock: (
    call: grpc.ServerUnaryCall<CheckAndReserveStockRequest__Output, CheckAndReserveStockResponse>,
    callback: grpc.sendUnaryData<CheckAndReserveStockResponse>
  ) => {
    // 1. Extract correlation ID (Request ID) from gRPC metadata (standard header propagation)
    const requestIdMetadata = call.metadata.get('x-request-id');
    const requestId = (requestIdMetadata && requestIdMetadata.length > 0) 
      ? (requestIdMetadata[0] as string) 
      : `inv-fallback-${Date.now()}`;

    // Establish a contextual child logger for this request
    const reqLogger = logger.child({ requestId });

    const { productId, quantity, orderId } = call.request;

    reqLogger.info({ productId, quantity, orderId }, 'gRPC CheckAndReserveStock request received');

    // 2. Validate request parameters (equivalent to request validation on REST)
    if (!productId || productId.trim() === '') {
      reqLogger.warn('Validation failed: Product ID is empty');
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        message: 'Product ID is required and cannot be empty.',
      });
    }

    if (quantity <= 0) {
      reqLogger.warn({ quantity }, 'Validation failed: Quantity must be greater than zero');
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        message: 'Quantity must be greater than zero.',
      });
    }

    try {
      // 3. Check product existence
      const product = inventoryRepository.getProduct(productId);
      if (!product) {
        reqLogger.error({ productId }, 'Product not found in repository');
        return callback({
          code: grpc.status.NOT_FOUND,
          message: `Product with ID '${productId}' was not found.`,
        });
      }

      // 4. Check stock availability and reserve
      const reservationResult = inventoryRepository.reserveStock(productId, quantity, orderId || requestId);

      if (!reservationResult.success) {
        reqLogger.warn({ productId, quantity, availableStock: reservationResult.updatedStock }, 'Stock reservation failed');
        // gRPC code FAILED_PRECONDITION is appropriate when the system is not in a state required for the operation (i.e. out of stock)
        return callback({
          code: grpc.status.FAILED_PRECONDITION,
          message: reservationResult.message,
        });
      }

      // 5. Success response
      reqLogger.info({ productId, quantity, updatedStock: reservationResult.updatedStock }, 'Stock successfully reserved');
      
      callback(null, {
        available: true,
        reserved: true,
        message: reservationResult.message,
        updatedStock: reservationResult.updatedStock ?? product.stock,
      });

    } catch (error) {
      reqLogger.error({ error }, 'Unexpected error during stock reservation');
      callback({
        code: grpc.status.INTERNAL,
        message: 'An unexpected internal server error occurred.',
      });
    }
  }
};
