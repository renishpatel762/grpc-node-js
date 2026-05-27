// =============================================================================
// order-service.ts — Order Business Logic
// =============================================================================
// WHY A SERVICE LAYER?
// Routes handle HTTP concerns (parsing, status codes, headers).
// Services handle BUSINESS LOGIC (validation, orchestration, state changes).
//
// This separation means:
// - Business logic is reusable (CLI tool, background job can call the same service)
// - Routes stay thin and focused on HTTP
// - Services are easier to unit test (no HTTP mocking needed)
//
// ORCHESTRATION FLOW:
// 1. Validate input
// 2. Create order (PENDING)
// 3. Call inventory-service via gRPC
// 4. If success → Confirm order (CONFIRMED)
// 5. If failure → Fail order (FAILED)
// =============================================================================

import { type Logger, generateRequestId, ValidationError } from "shared";
import { CreateOrderSchema, type CreateOrderInput } from "../schemas/order-schema.js";
import { orderStore, type Order } from "../store/order-store.js";
import {
  InventoryGrpcClient,
  type ReserveStockResponse,
} from "../grpc-client/inventory-client.js";

export interface CreateOrderResult {
  order: Order;
  reservation: ReserveStockResponse | null;
}

export class OrderService {
  private inventoryClient: InventoryGrpcClient;
  private logger: Logger;

  constructor(inventoryClient: InventoryGrpcClient, logger: Logger) {
    this.inventoryClient = inventoryClient;
    this.logger = logger.child({ component: "order-service" });
  }

  /**
   * Create a new order.
   *
   * This method orchestrates the entire order creation flow:
   * 1. Validate the input (fail fast on bad data)
   * 2. Create a PENDING order in the store
   * 3. Call inventory-service via gRPC to reserve stock
   * 4. Update the order status based on the result
   */
  async createOrder(
    input: unknown,
    requestId?: string
  ): Promise<CreateOrderResult> {
    const reqId = requestId || generateRequestId();
    const log = this.logger.child({ requestId: reqId });

    // -----------------------------------------------------------------------
    // Step 1: Validate Input
    // -----------------------------------------------------------------------
    // WHY validate here AND in the route? Defense in depth.
    // The route validates for HTTP concerns (400 response).
    // The service validates for business logic (reusable across transports).
    // -----------------------------------------------------------------------
    log.info({ input }, "📝 Creating new order");

    const parseResult = CreateOrderSchema.safeParse(input);
    if (!parseResult.success) {
      const fieldErrors = parseResult.error.flatten().fieldErrors;
      const errorDetails: Record<string, string[]> = {};
      for (const [key, messages] of Object.entries(fieldErrors)) {
        if (messages) {
          errorDetails[key] = messages;
        }
      }
      log.warn({ errors: errorDetails }, "❌ Order validation failed");
      throw new ValidationError("Invalid order data", errorDetails);
    }

    const validInput: CreateOrderInput = parseResult.data;

    // -----------------------------------------------------------------------
    // Step 2: Create PENDING Order
    // -----------------------------------------------------------------------
    // WHY create before gRPC call? If the gRPC call fails, we still have
    // a record of the attempt. This is useful for:
    // - Debugging (what orders were attempted?)
    // - Analytics (what products are people trying to buy?)
    // - Retry logic (resume from PENDING state)
    // -----------------------------------------------------------------------
    const order = orderStore.createOrder(
      validInput.productId,
      validInput.quantity,
      validInput.customerName
    );

    log.info(
      { orderId: order.orderId, productId: validInput.productId },
      "📋 Order created with PENDING status"
    );

    // -----------------------------------------------------------------------
    // Step 3: Call Inventory Service via gRPC
    // -----------------------------------------------------------------------
    // This is THE key gRPC call — the core of inter-service communication.
    // The gRPC client handles:
    // - Serializing the request to protobuf binary
    // - Sending over HTTP/2
    // - Setting a deadline (5s timeout)
    // - Retrying on UNAVAILABLE (3 attempts)
    // - Deserializing the protobuf response
    // -----------------------------------------------------------------------
    try {
      log.info(
        {
          orderId: order.orderId,
          productId: validInput.productId,
          quantity: validInput.quantity,
        },
        "📡 Calling inventory-service via gRPC"
      );

      const reservation = await this.inventoryClient.checkAndReserveStock({
        requestId: reqId,
        productId: validInput.productId,
        quantity: validInput.quantity,
      });

      // -----------------------------------------------------------------------
      // Step 4a: Stock Reserved → Confirm Order
      // -----------------------------------------------------------------------
      const confirmedOrder = orderStore.confirmOrder(
        order.orderId,
        reservation.reservationId,
        reservation.message
      );

      log.info(
        {
          orderId: order.orderId,
          reservationId: reservation.reservationId,
          remainingStock: reservation.remainingStock,
        },
        "✅ Order confirmed — stock reserved"
      );

      return {
        order: confirmedOrder || order,
        reservation,
      };
    } catch (error) {
      // -----------------------------------------------------------------------
      // Step 4b: Reservation Failed → Fail Order
      // -----------------------------------------------------------------------
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      orderStore.failOrder(order.orderId, errorMessage);

      log.error(
        { orderId: order.orderId, error: errorMessage },
        "❌ Order failed — could not reserve stock"
      );

      // Re-throw for the route handler to convert to HTTP response
      throw error;
    }
  }
}
