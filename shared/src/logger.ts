// =============================================================================
// logger.ts — Structured Logging with Pino
// =============================================================================
// WHY PINO?
// - 5x faster than Winston (benchmarks: https://github.com/pinojs/pino/blob/main/docs/benchmarks.md)
// - Outputs structured JSON (ndjson) — perfect for log aggregation (ELK, Datadog, Loki)
// - Native Fastify integration (Fastify was built by the same team!)
// - Child loggers for adding context (request ID, service name)
//
// PRODUCTION USE CASE:
// - JSON logs are piped to stdout → collected by fluentd/filebeat → sent to Elasticsearch
// - Request IDs in every log line enable distributed tracing
// - Log levels filter noise in production (set to "warn" or "error")
// =============================================================================

import pino from "pino";

export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace";

/**
 * Creates a Pino logger instance for a specific service.
 *
 * WHY child loggers? Every log line automatically includes the service name,
 * so when you aggregate logs from multiple services, you can filter by service.
 *
 * @param serviceName - Name of the microservice (e.g., "order-service")
 * @param level - Minimum log level to output
 */
export function createLogger(serviceName: string, level: LogLevel = "info") {
  return pino({
    name: serviceName,
    level,

    // Pretty-print in development for human readability.
    // In production, raw JSON is more efficient for log pipelines.
    transport:
      process.env.NODE_ENV !== "production"
        ? {
            target: "pino-pretty",
            options: {
              colorize: true,
              translateTime: "SYS:standard",
              ignore: "pid,hostname",
            },
          }
        : undefined,

    // Base fields added to EVERY log line from this logger
    base: {
      service: serviceName,
    },

    // Custom serializers for common objects
    serializers: {
      err: pino.stdSerializers.err,
      req: pino.stdSerializers.req,
      res: pino.stdSerializers.res,
    },
  });
}

export type Logger = pino.Logger;
