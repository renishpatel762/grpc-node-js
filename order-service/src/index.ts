import Fastify from 'fastify';
import { randomUUID } from 'crypto';
import { config } from './config';
import { logger } from './logger';
import { orderRoutes } from './routes';
import { inventoryClient } from './client';

// 1. Initialize Fastify Server
const fastify = Fastify({
  // Disable built-in logging as we will format logs cleanly using our custom Pino instance
  logger: false,
  // Custom request ID generator using x-request-id header or a new UUID
  genReqId: (req) => (req.headers['x-request-id'] as string) || `req-${randomUUID()}`,
});

// 2. Fastify Request Lifecycle Hooks for Structured Logging
fastify.addHook('onRequest', (request, reply, done) => {
  // Attach a contextual child logger with the Request ID to the request object
  request.log = logger.child({ requestId: request.id });
  
  request.log.info(
    { method: request.method, url: request.url, ip: request.ip },
    'HTTP Request received'
  );
  done();
});

fastify.addHook('onResponse', (request, reply, done) => {
  request.log.info(
    { statusCode: reply.statusCode, responseTimeMs: reply.getResponseTime() },
    'HTTP Request processed'
  );
  done();
});

// 3. Register Routes
fastify.register(orderRoutes);

// 4. Start HTTP Server
async function main() {
  try {
    const bindAddress = '0.0.0.0';
    await fastify.listen({ port: config.PORT, host: bindAddress });
    logger.info(`🚀 HTTP Order Service listening on http://localhost:${config.PORT}`);
  } catch (error) {
    logger.fatal({ error }, '❌ Failed to start HTTP Order Service');
    process.exit(1);
  }
}

// 5. Graceful Shutdown Handlers
const handleShutdown = async (signal: string) => {
  logger.warn(`Received ${signal}. Starting graceful shutdown of Order Service...`);

  // Define a timeout for forcing shutdown
  const forceTimeout = setTimeout(() => {
    logger.error('Graceful shutdown timed out. Forcing process exit.');
    process.exit(1);
  }, 5000);
  forceTimeout.unref();

  try {
    // Stop the Fastify HTTP server (stops accepting new connections, drains existing ones)
    await fastify.close();
    logger.info('HTTP server closed.');

    // Close the gRPC client channel. This releases the sockets and pending HTTP/2 connections.
    inventoryClient.close();
    logger.info('gRPC client channel connection closed.');

    clearTimeout(forceTimeout);
    logger.info('Graceful shutdown complete. Exiting process.');
    process.exit(0);
  } catch (error) {
    logger.error({ error }, 'Error during graceful shutdown');
    process.exit(1);
  }
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

main();
