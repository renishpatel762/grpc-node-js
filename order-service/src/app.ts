import Fastify, { type FastifyInstance } from "fastify";
import { type Logger, AppError, ValidationError } from "shared";
import requestIdPlugin from "./plugins/request-id.js";
import { orderRoutes } from "./routes/order-routes.js";
import { healthRoutes } from "./routes/health-routes.js";
import { OrderService } from "./services/order-service.js";

/**
 * Build the Fastify application with all plugins and routes.
 */
export function buildApp(
  orderService: OrderService,
  logger: Logger
): FastifyInstance {
  const app = Fastify({
    loggerInstance: logger as any,
    disableRequestLogging: false,
  });

  // Register plugins
  app.register(requestIdPlugin);

  // Register routes
  app.register(healthRoutes);
  app.register(orderRoutes, { orderService });

  // -----------------------------------------------------------------------
  // Centralized Error Handler
  // -----------------------------------------------------------------------
  // WHY centralized? Every error goes through ONE place:
  // - Consistent error response format
  // - Consistent logging
  // - No forgotten error handling in routes
  // -----------------------------------------------------------------------
  app.setErrorHandler((error, request, reply) => {
    const requestId = request.requestId || "unknown";

    if (error instanceof ValidationError) {
      request.log.warn(
        { error: error.message, details: error.details },
        "Validation error"
      );
      return reply.status(400).send({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: error.message,
          details: error.details,
        },
        meta: { requestId },
      });
    }

    if (error instanceof AppError) {
      const level = error.isOperational ? "warn" : "error";
      request.log[level](
        { error: error.message, statusCode: error.statusCode },
        "Application error"
      );
      return reply.status(error.statusCode).send({
        success: false,
        error: {
          code: error.name,
          message: error.message,
        },
        meta: { requestId },
      });
    }

    // Unexpected errors (bugs)
    request.log.error(
      { error: error.message, stack: error.stack },
      "Unexpected error"
    );
    return reply.status(500).send({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
      },
      meta: { requestId },
    });
  });

  return app;
}
