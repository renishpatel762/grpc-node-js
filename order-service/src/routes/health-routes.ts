import { type FastifyInstance } from "fastify";
import { orderStore } from "../store/order-store.js";

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get("/health", async (_request, reply) => {
    return reply.status(200).send({
      status: "healthy",
      service: "order-service",
      uptime: process.uptime(),
      orderCount: orderStore.getOrderCount(),
      timestamp: new Date().toISOString(),
    });
  });
}
