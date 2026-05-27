import { type FastifyInstance } from "fastify";
import { AppError, ValidationError } from "shared";
import { OrderService } from "../services/order-service.js";

export async function orderRoutes(
  fastify: FastifyInstance,
  opts: { orderService: OrderService }
): Promise<void> {
  const { orderService } = opts;

  /**
   * POST /orders — Create a new order.
   * Flow: Validate → Create PENDING order → gRPC call → Confirm/Fail order
   */
  fastify.post("/orders", async (request, reply) => {
    const log = request.log.child({ route: "POST /orders" });
    log.info({ body: request.body }, "Incoming order request");

    try {
      const result = await orderService.createOrder(
        request.body,
        request.requestId
      );

      return reply.status(201).send({
        success: true,
        data: {
          orderId: result.order.orderId,
          status: result.order.status,
          productId: result.order.productId,
          quantity: result.order.quantity,
          customerName: result.order.customerName,
          reservationId: result.order.reservationId,
          message: result.order.totalMessage,
          createdAt: result.order.createdAt.toISOString(),
        },
        meta: {
          requestId: request.requestId,
          remainingStock: result.reservation?.remainingStock ?? null,
        },
      });
    } catch (error) {
      // Let the centralized error handler deal with it
      throw error;
    }
  });
}
