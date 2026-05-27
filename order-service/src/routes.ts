import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { checkAndReserveStock, inventoryClient } from './client';
import { mapGrpcToHttpError } from './errors';
import { logger } from './logger';
import { randomUUID } from 'crypto';

// In-memory data store for orders
export interface Order {
  id: string;
  productId: string;
  quantity: number;
  status: 'COMPLETED' | 'FAILED';
  createdAt: string;
  updatedStock?: number;
  message: string;
}

export const ordersDatabase: Order[] = [];

// Zod validation schema for creating orders
const createOrderSchema = z.object({
  productId: z.string({
    required_error: 'productId is required',
    invalid_type_error: 'productId must be a string',
  }).trim().min(1, 'productId cannot be empty'),
  
  quantity: z.number({
    required_error: 'quantity is required',
    invalid_type_error: 'quantity must be a number',
  }).int('quantity must be a whole integer').positive('quantity must be greater than zero'),
});

export async function orderRoutes(fastify: FastifyInstance) {
  
  /**
   * POST /orders
   * Validates input, propagates Request ID, calls Inventory service via gRPC,
   * handles error conversion, and creates order records.
   */
  fastify.post('/orders', async (request, reply) => {
    // 1. Extract request ID from Fastify (which generates one automatically if configured, or fallback)
    const requestId = request.id || `req-${randomUUID()}`;
    const reqLogger = logger.child({ requestId });

    // 2. Validate request body with Zod
    const validationResult = createOrderSchema.safeParse(request.body);
    if (!validationResult.success) {
      reqLogger.warn({ errors: validationResult.error.format() }, 'HTTP request validation failed');
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        details: validationResult.error.flatten().fieldErrors,
      });
    }

    const { productId, quantity } = validationResult.data;
    const orderId = `ord-${randomUUID()}`;

    reqLogger.info({ orderId, productId, quantity }, 'Processing new order request');

    try {
      // 3. Invoke inventory-service via gRPC client wrapper
      const rpcResponse = await checkAndReserveStock(productId, quantity, orderId, requestId);

      // 4. Create and store completed order
      const newOrder: Order = {
        id: orderId,
        productId,
        quantity,
        status: 'COMPLETED',
        createdAt: new Date().toISOString(),
        updatedStock: rpcResponse.updatedStock,
        message: rpcResponse.message || 'Order completed and stock reserved.',
      };

      ordersDatabase.push(newOrder);

      reqLogger.info({ orderId, productId, quantity, updatedStock: rpcResponse.updatedStock }, 'Order completed successfully');
      
      return reply.status(201).send(newOrder);

    } catch (error: any) {
      // 5. Create failed order record for auditing
      const failedOrder: Order = {
        id: orderId,
        productId,
        quantity,
        status: 'FAILED',
        createdAt: new Date().toISOString(),
        message: error.message || 'Failed due to internal error',
      };
      
      ordersDatabase.push(failedOrder);

      // 6. Map and return appropriate HTTP error response
      const httpError = mapGrpcToHttpError(error);
      reqLogger.error({ error, httpError }, 'Failed to process order via gRPC');

      return reply.status(httpError.statusCode).send(httpError);
    }
  });

  /**
   * GET /orders
   * Expose in-memory orders list.
   */
  fastify.get('/orders', async (request, reply) => {
    return ordersDatabase;
  });

  /**
   * GET /health
   * Dynamic health check checking both HTTP state and gRPC channel connectivity.
   * 
   * Production Rationale:
   * A health check should not just return "200 OK". It must check critical backing dependencies
   * so orchestration platforms like Kubernetes can determine if the service is truly healthy.
   */
  fastify.get('/health', async (request, reply) => {
    // Check gRPC channel connectivity state:
    // 0: IDLE, 1: CONNECTING, 2: READY, 3: TRANSIENT_FAILURE, 4: SHUTDOWN
    const connectivityState = inventoryClient.getChannel().getConnectivityState(false);
    
    // We expect the state to be READY (2) or IDLE (0) if not recently used.
    // If it's in TRANSIENT_FAILURE (3), the channel is unhealthy.
    const isInventoryConnected = connectivityState !== 3 && connectivityState !== 4;

    const healthStatus = {
      status: isInventoryConnected ? 'UP' : 'DOWN',
      timestamp: new Date().toISOString(),
      services: {
        orderService: 'UP',
        inventoryService: {
          status: isInventoryConnected ? 'UP' : 'DOWN',
          channelState: connectivityState, // numeric code for debugging
        }
      }
    };

    if (!isInventoryConnected) {
      return reply.status(503).send(healthStatus);
    }

    return healthStatus;
  });
}
