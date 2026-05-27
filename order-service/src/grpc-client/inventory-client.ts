// =============================================================================
// inventory-client.ts — gRPC Client with Retries and Deadlines
// =============================================================================
// WHY A gRPC CLIENT?
// order-service needs to call inventory-service's CheckAndReserveStock RPC.
// This module:
// 1. Creates a gRPC client stub from the proto definition
// 2. Wraps it with retry logic (exponential backoff)
// 3. Sets deadlines on every call (prevents hanging)
// 4. Maps gRPC errors to our custom error types
//
// PRODUCTION CONSIDERATIONS:
// - Use connection pooling for high-throughput
// - Use circuit breakers (stop calling a failing service temporarily)
// - Use OpenTelemetry for distributed tracing
// - Use TLS for secure communication
// =============================================================================

import path from "node:path";
import { fileURLToPath } from "node:url";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import {
  type Logger,
  grpcStatusName,
  grpcStatusToHttp,
  AppError,
  ServiceUnavailableError,
  DeadlineExceededError,
} from "shared";

// Resolve proto path relative to project root
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTO_PATH = path.resolve(__dirname, "../../../proto/inventory.proto");

// ---------------------------------------------------------------------------
// Types for the gRPC messages (manually defined for dynamic loading)
// ---------------------------------------------------------------------------

export interface ReserveStockRequest {
  requestId: string;
  productId: string;
  quantity: number;
}

export interface ReserveStockResponse {
  success: boolean;
  reservationId: string;
  remainingStock: number;
  message: string;
}

// ---------------------------------------------------------------------------
// gRPC Client Class
// ---------------------------------------------------------------------------

export class InventoryGrpcClient {
  private client: grpc.Client & Record<string, Function>;
  private logger: Logger;
  private deadlineMs: number;
  private maxRetries: number;

  constructor(
    address: string,
    logger: Logger,
    deadlineMs: number = 5000,
    maxRetries: number = 3
  ) {
    this.logger = logger.child({ component: "grpc-client" });
    this.deadlineMs = deadlineMs;
    this.maxRetries = maxRetries;

    // -----------------------------------------------------------------------
    // Step 1: Load the proto definition (same as server side)
    // -----------------------------------------------------------------------
    const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    });

    const proto = grpc.loadPackageDefinition(packageDefinition);
    const inventoryPackage = proto.inventory as Record<string, unknown>;
    const InventoryService = inventoryPackage.InventoryService as grpc.ServiceClientConstructor;

    // -----------------------------------------------------------------------
    // Step 2: Create the client stub
    // -----------------------------------------------------------------------
    // WHY insecure? For local development / learning.
    // PRODUCTION: Use grpc.credentials.createSsl() with CA certificates.
    //
    // Channel options control connection behavior:
    // - keepalive: Detect dead connections faster
    // - initial/max backoff: Control reconnection timing
    // -----------------------------------------------------------------------
    this.client = new InventoryService(
      address,
      grpc.credentials.createInsecure(),
      {
        "grpc.keepalive_time_ms": 10_000,
        "grpc.keepalive_timeout_ms": 5_000,
        "grpc.initial_reconnect_backoff_ms": 1_000,
        "grpc.max_reconnect_backoff_ms": 10_000,
      }
    ) as grpc.Client & Record<string, Function>;

    this.logger.info({ address }, "🔌 gRPC client created for InventoryService");
  }

  /**
   * Call CheckAndReserveStock with retries and deadline.
   *
   * RETRY STRATEGY:
   * - Only retry on UNAVAILABLE (transient network error)
   * - Exponential backoff: 200ms → 400ms → 800ms (prevents thundering herd)
   * - Max 3 retries by default
   * - Don't retry on INVALID_ARGUMENT, NOT_FOUND, etc. (those won't change)
   *
   * DEADLINE:
   * - Every gRPC call gets a deadline (max time to wait for response)
   * - Without deadlines, a hung server causes the client to hang too
   * - This is called "cascading failure" — the #1 cause of outages
   */
  async checkAndReserveStock(
    request: ReserveStockRequest
  ): Promise<ReserveStockResponse> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          // Exponential backoff: 200ms, 400ms, 800ms, ...
          const backoffMs = 200 * Math.pow(2, attempt - 1);
          this.logger.warn(
            {
              attempt,
              maxRetries: this.maxRetries,
              backoffMs,
              requestId: request.requestId,
            },
            `🔄 Retrying gRPC call (attempt ${attempt}/${this.maxRetries})`
          );
          await this.sleep(backoffMs);
        }

        return await this.makeCall(request);
      } catch (error) {
        lastError = error as Error;

        // Only retry on UNAVAILABLE — all other errors are permanent
        if (this.isRetryableError(error)) {
          this.logger.warn(
            {
              attempt,
              error: (error as Error).message,
              requestId: request.requestId,
            },
            "⚠️ Retryable gRPC error"
          );
          continue;
        }

        // Non-retryable error — throw immediately
        throw this.mapGrpcError(error);
      }
    }

    // All retries exhausted
    this.logger.error(
      {
        maxRetries: this.maxRetries,
        requestId: request.requestId,
        error: lastError?.message,
      },
      "❌ All gRPC retries exhausted"
    );

    throw new ServiceUnavailableError(
      "inventory-service",
      `All ${this.maxRetries} retries exhausted: ${lastError?.message}`
    );
  }

  /**
   * Make a single gRPC call with a deadline.
   */
  private makeCall(request: ReserveStockRequest): Promise<ReserveStockResponse> {
    return new Promise((resolve, reject) => {
      // -----------------------------------------------------------------------
      // Set the deadline
      // -----------------------------------------------------------------------
      // WHY: Deadlines propagate through the call chain.
      // If order-service sets a 5s deadline, inventory-service knows
      // it has at most 5s to respond (and can check this in the handler).
      // -----------------------------------------------------------------------
      const deadline = new Date(Date.now() + this.deadlineMs);

      this.logger.debug(
        {
          requestId: request.requestId,
          productId: request.productId,
          quantity: request.quantity,
          deadlineMs: this.deadlineMs,
        },
        "📡 Calling CheckAndReserveStock"
      );

      this.client.CheckAndReserveStock(
        request,
        { deadline },
        (error: grpc.ServiceError | null, response: ReserveStockResponse) => {
          if (error) {
            this.logger.error(
              {
                requestId: request.requestId,
                grpcCode: error.code,
                grpcStatus: grpcStatusName(error.code),
                message: error.details || error.message,
              },
              "❌ gRPC call failed"
            );
            reject(error);
            return;
          }

          this.logger.info(
            {
              requestId: request.requestId,
              success: response.success,
              reservationId: response.reservationId,
              remainingStock: response.remainingStock,
            },
            "✅ gRPC call succeeded"
          );

          resolve(response);
        }
      );
    });
  }

  /**
   * Check if a gRPC error is retryable.
   * Only UNAVAILABLE is safe to retry — it means the server is temporarily down.
   */
  private isRetryableError(error: unknown): boolean {
    const grpcError = error as grpc.ServiceError;
    return grpcError.code === grpc.status.UNAVAILABLE;
  }

  /**
   * Map a raw gRPC error to our custom error types.
   * This gives the rest of the application typed errors to work with.
   */
  private mapGrpcError(error: unknown): AppError {
    const grpcError = error as grpc.ServiceError;
    const httpStatus = grpcStatusToHttp(grpcError.code);
    const statusName = grpcStatusName(grpcError.code);

    if (grpcError.code === grpc.status.DEADLINE_EXCEEDED) {
      return new DeadlineExceededError(
        "CheckAndReserveStock",
        this.deadlineMs
      );
    }

    if (grpcError.code === grpc.status.UNAVAILABLE) {
      return new ServiceUnavailableError(
        "inventory-service",
        grpcError.details || grpcError.message
      );
    }

    // For all other gRPC errors, create a generic AppError with proper codes
    return new AppError(
      grpcError.details || grpcError.message || `gRPC error: ${statusName}`,
      httpStatus,
      grpcError.code,
      true
    );
  }

  /**
   * Close the gRPC client connection.
   * Called during graceful shutdown.
   */
  close(): void {
    this.client.close();
    this.logger.info("🔌 gRPC client connection closed");
  }

  /**
   * Helper: sleep for a given number of milliseconds.
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
