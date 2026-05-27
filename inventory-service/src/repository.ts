import { logger } from './logger';

export interface Product {
  id: string;
  name: string;
  stock: number;
  price: number;
}

/**
 * In-Memory Product Database Repository.
 * 
 * Production Rationale:
 * In a real production system, this class would interact with a database such as:
 * - PostgreSQL/MySQL for transactional, ACID-compliant order and inventory data.
 * - Redis for high-throughput, low-latency distributed locks and stock counting.
 * 
 * For simplicity and learning, we use a local Map. However, we preserve the separation
 * of concerns pattern by wrapping database access inside this repository layer.
 */
class InventoryRepository {
  private products = new Map<string, Product>();

  constructor() {
    this.seed();
  }

  private seed() {
    const initialProducts: Product[] = [
      { id: 'prod-laptop', name: 'Premium Developer Laptop', stock: 10, price: 1499.99 },
      { id: 'prod-phone', name: 'Flagship Smartphone', stock: 5, price: 999.99 },
      { id: 'prod-headphones', name: 'Noise Cancelling Headphones', stock: 0, price: 299.99 }, // Out of stock
    ];

    for (const product of initialProducts) {
      this.products.set(product.id, product);
    }
    logger.info('📦 In-memory inventory repository seeded with test products');
  }

  /**
   * Retrieves a product by its ID.
   */
  public getProduct(id: string): Product | undefined {
    return this.products.get(id);
  }

  /**
   * Checks and reserves stock for a product in a thread-safe (single-threaded event loop) manner.
   * 
   * Production Note:
   * In a distributed production system with multiple instances of inventory-service, 
   * this operation requires a distributed lock (e.g. Redlock with Redis) or a database
   * transaction with row-level locks (e.g. SELECT FOR UPDATE in PostgreSQL) to prevent
   * race conditions where two orders consume the same last unit of stock.
   */
  public reserveStock(
    productId: string, 
    quantity: number, 
    orderId: string
  ): { success: boolean; message: string; updatedStock?: number } {
    const product = this.products.get(productId);

    if (!product) {
      return {
        success: false,
        message: `Product ${productId} not found`,
      };
    }

    if (product.stock < quantity) {
      return {
        success: false,
        message: `Insufficient stock for product ${productId}. Requested: ${quantity}, Available: ${product.stock}`,
        updatedStock: product.stock,
      };
    }

    // Decrement inventory stock (reservation)
    product.stock -= quantity;
    this.products.set(productId, product);

    logger.info({ orderId, productId, quantity, remainingStock: product.stock }, 'Stock reserved successfully');

    return {
      success: true,
      message: 'Stock reserved successfully',
      updatedStock: product.stock,
    };
  }

  /**
   * Get all products (for debugging/diagnostics).
   */
  public getAllProducts(): Product[] {
    return Array.from(this.products.values());
  }
}

export const inventoryRepository = new InventoryRepository();
