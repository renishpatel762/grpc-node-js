// =============================================================================
// inventory-handler.ts — gRPC Handler for CheckAndReserveStock
// =============================================================================
// WHY HANDLERS? Separation of concerns:
// - server.ts: Sets up the gRPC server (infrastructure)
// - handler: Implements the business logic (domain)
// - store: Manages data (persistence)
//
// This is the same pattern as Express/Fastify route handlers, but for gRPC.
//
// gRPC HANDLER ANATOMY:
// - Receives a `call` object with the request data
// - Receives a `callback` function to send the response
// - Must ALWAYS call the callback (or the client hangs forever)
// - Uses gRPC status codes (not HTTP) for error responses
// =============================================================================

import * as grpc from "@grpc/grpc-js";
import { createLogger } from "shared";
import { inventoryStore } from "../store/inventory-store.js";

const logger = createLogger("inventory-handler", "info");

// ---------------------------------------------------------------------------
// Type definitions for the gRPC call/callback
// ---------------------------------------------------------------------------
// WHY manual types? With dynamic proto loading, TypeScript doesn't know the
// message shapes. In production with static code generation, these would be
// auto-generated. For learning, we define them manually.
// ---------------------------------------------------------------------------

interface ReserveStockRequest {
  requestId: string;
  productId: string;
  quantity: number;
}

interface ReserveStockResponse {
  success: boolean;
  reservationId: string;
  remainingStock: number;
  message: string;
}

type GrpcCallback<T> = (
  error: grpc.ServiceError | null,
  response?: T
) => void;

// ---------------------------------------------------------------------------
// Handler Implementation
// ---------------------------------------------------------------------------

/**
 * CheckAndReserveStock — Unary RPC Handler
 *
 * FLOW:
 * 1. Extract request data from the gRPC call
 * 2. Check if the deadline has already expired (short-circuit)
 * 3. Validate the request fields
 * 4. Look up the product
 * 5. Check stock availability
 * 6. Reserve stock atomically
 * 7. Return success response
 *
 * ERROR HANDLING:
 * - Each error returns a specific gRPC status code
 * - The client (order-service) maps these to HTTP status codes
 */
export function checkAndReserveStock(
  call: grpc.ServerUnaryCall<ReserveStockRequest, ReserveStockResponse>,
  callback: GrpcCallback<ReserveStockResponse>
): void {
  const request = call.request;
  const requestId = request.requestId || "unknown";

  // Create a child logger with the request ID for traceability
  const log = logger.child({ requestId });

  log.info(
    { productId: request.productId, quantity: request.quantity },
    "📦 Received CheckAndReserveStock request"
  );

  // -------------------------------------------------------------------------
  // Step 1: Check gRPC Deadline
  // -------------------------------------------------------------------------
  // WHY? If the client has already timed out, there's no point doing work.
  // The response would be discarded anyway. This saves server resources.
  //
  // PRODUCTION: This prevents cascading timeouts in deep call chains.
  // Service A → B → C → D: If A's deadline expires, B/C/D should stop.
  // -------------------------------------------------------------------------
  const deadline = call.getDeadline();
  if (typeof deadline === "object" && deadline < new Date()) {
    log.warn("⏰ Request deadline already exceeded, aborting");
    return callback({
      code: grpc.status.DEADLINE_EXCEEDED,
      message: "Request deadline exceeded before processing",
      name: "DEADLINE_EXCEEDED",
      details: "Request deadline exceeded before processing",
      metadata: new grpc.Metadata(),
    });
  }

  // -------------------------------------------------------------------------
  // Step 2: Validate Request Fields
  // -------------------------------------------------------------------------
  // WHY server-side validation? Never trust the client — even internal ones.
  // The proto schema ensures correct types, but not business rules.
  // -------------------------------------------------------------------------
  if (!request.productId) {
    log.warn("❌ Missing product_id in request");
    return callback({
      code: grpc.status.INVALID_ARGUMENT,
      message: "product_id is required",
      name: "INVALID_ARGUMENT",
      details: "product_id is required",
      metadata: new grpc.Metadata(),
    });
  }

  if (!request.quantity || request.quantity <= 0) {
    log.warn({ quantity: request.quantity }, "❌ Invalid quantity");
    return callback({
      code: grpc.status.INVALID_ARGUMENT,
      message: "quantity must be a positive integer",
      name: "INVALID_ARGUMENT",
      details: "quantity must be a positive integer",
      metadata: new grpc.Metadata(),
    });
  }

  // -------------------------------------------------------------------------
  // Step 3: Check Product Exists
  // -------------------------------------------------------------------------
  const product = inventoryStore.getProduct(request.productId);
  if (!product) {
    log.warn({ productId: request.productId }, "❌ Product not found");
    return callback({
      code: grpc.status.NOT_FOUND,
      message: `Product '${request.productId}' not found in inventory`,
      name: "NOT_FOUND",
      details: `Product '${request.productId}' not found in inventory`,
      metadata: new grpc.Metadata(),
    });
  }

  // -------------------------------------------------------------------------
  // Step 4: Check Stock Availability
  // -------------------------------------------------------------------------
  const available = inventoryStore.getAvailableStock(request.productId);
  if (available < request.quantity) {
    log.warn(
      {
        productId: request.productId,
        requested: request.quantity,
        available,
      },
      "❌ Insufficient stock"
    );
    return callback({
      code: grpc.status.FAILED_PRECONDITION,
      message: `Insufficient stock for '${product.name}': requested ${request.quantity}, available ${available}`,
      name: "FAILED_PRECONDITION",
      details: `Insufficient stock for '${product.name}': requested ${request.quantity}, available ${available}`,
      metadata: new grpc.Metadata(),
    });
  }

  // -------------------------------------------------------------------------
  // Step 5: Reserve Stock (Atomic Operation)
  // -------------------------------------------------------------------------
  const reservation = inventoryStore.reserveStock(
    request.productId,
    request.quantity,
    requestId
  );

  if (!reservation) {
    // Race condition (shouldn't happen in single-threaded Node.js, but good practice)
    log.error("❌ Reservation failed unexpectedly");
    return callback({
      code: grpc.status.INTERNAL,
      message: "Failed to reserve stock due to an internal error",
      name: "INTERNAL",
      details: "Failed to reserve stock due to an internal error",
      metadata: new grpc.Metadata(),
    });
  }

  // -------------------------------------------------------------------------
  // Step 6: Return Success Response
  // -------------------------------------------------------------------------
  const remainingStock = inventoryStore.getAvailableStock(request.productId);

  log.info(
    {
      reservationId: reservation.reservationId,
      remainingStock,
      product: product.name,
    },
    "✅ Stock reserved successfully"
  );

  callback(null, {
    success: true,
    reservationId: reservation.reservationId,
    remainingStock,
    message: `Successfully reserved ${request.quantity} unit(s) of '${product.name}'`,
  });
}
