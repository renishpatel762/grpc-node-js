// =============================================================================
// order-store.ts — In-Memory Order Storage
// =============================================================================
// WHY: Same pattern as inventory-store — a repository that abstracts storage.
// In production, swap this with PostgreSQL + Prisma/Drizzle.
//
// ORDER STATES:
// - PENDING: Order created, waiting for stock reservation
// - CONFIRMED: Stock reserved successfully
// - FAILED: Stock reservation failed
//
// In a real system, you'd have more states:
// PENDING → CONFIRMED → PAID → SHIPPED → DELIVERED → COMPLETED
// =============================================================================

export type OrderStatus = "PENDING" | "CONFIRMED" | "FAILED";

export interface Order {
  orderId: string;
  productId: string;
  quantity: number;
  customerName: string;
  status: OrderStatus;
  reservationId: string | null;
  totalMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

class OrderStore {
  private orders: Map<string, Order> = new Map();
  private orderCounter = 0;

  /**
   * Create a new order and store it.
   */
  createOrder(
    productId: string,
    quantity: number,
    customerName: string
  ): Order {
    this.orderCounter++;
    const orderId = `ORD-${String(this.orderCounter).padStart(6, "0")}`;

    const order: Order = {
      orderId,
      productId,
      quantity,
      customerName,
      status: "PENDING",
      reservationId: null,
      totalMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.orders.set(orderId, order);
    return order;
  }

  /**
   * Mark an order as confirmed with a reservation ID.
   */
  confirmOrder(orderId: string, reservationId: string, message: string): Order | null {
    const order = this.orders.get(orderId);
    if (!order) return null;

    order.status = "CONFIRMED";
    order.reservationId = reservationId;
    order.totalMessage = message;
    order.updatedAt = new Date();

    return order;
  }

  /**
   * Mark an order as failed with a reason.
   */
  failOrder(orderId: string, reason: string): Order | null {
    const order = this.orders.get(orderId);
    if (!order) return null;

    order.status = "FAILED";
    order.totalMessage = reason;
    order.updatedAt = new Date();

    return order;
  }

  /**
   * Get an order by ID.
   */
  getOrder(orderId: string): Order | null {
    return this.orders.get(orderId) ?? null;
  }

  /**
   * Get all orders (for debugging).
   */
  getAllOrders(): Order[] {
    return Array.from(this.orders.values());
  }

  /**
   * Get total order count.
   */
  getOrderCount(): number {
    return this.orders.size;
  }
}

// Singleton instance
export const orderStore = new OrderStore();
