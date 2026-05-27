// =============================================================================
// index.ts — Barrel Export for Shared Package
// =============================================================================
// WHY: A barrel file re-exports everything from a single entry point.
// Other packages can do: import { createLogger, AppError } from "shared"
// instead of importing from individual files.
// =============================================================================

export {
  loadOrderServiceConfig,
  loadInventoryServiceConfig,
  type OrderServiceConfig,
  type InventoryServiceConfig,
} from "./config.js";

export { createLogger, type Logger, type LogLevel } from "./logger.js";

export {
  AppError,
  ValidationError,
  NotFoundError,
  InsufficientStockError,
  ServiceUnavailableError,
  DeadlineExceededError,
  InternalError,
} from "./errors.js";

export { grpcStatusToHttp, grpcStatusName } from "./grpc-status-map.js";

export { generateRequestId } from "./request-id.js";
