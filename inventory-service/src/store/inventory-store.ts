// =============================================================================
// inventory-store.ts — In-Memory Inventory Storage
// =============================================================================
// WHY IN-MEMORY? For learning, we avoid database complexity. But notice:
// - We use a Map (like a DB table with primary key lookup)
// - We expose methods like getProduct(), reserveStock() (like a repository)
// - Swapping to PostgreSQL later means only changing THIS file
//
// This is the REPOSITORY PATTERN: business logic never touches storage
// directly — it goes through a repository interface.
//
// PRODUCTION: Replace Map with PostgreSQL/MongoDB + transactions for atomicity.
// =============================================================================

export interface InventoryItem {
  productId: string;
  name: string;
  stock: number;
  reservedStock: number; // Stock reserved but not yet fulfilled
}

export interface Reservation {
  reservationId: string;
  productId: string;
  quantity: number;
  createdAt: Date;
}

class InventoryStore {
  // WHY Map? O(1) lookup by product ID — same as a DB index
  private products: Map<string, InventoryItem> = new Map();
  private reservations: Map<string, Reservation> = new Map();

  constructor() {
    this.seedData();
  }

  /**
   * Seed initial inventory data.
   * In production, this data comes from the database.
   */
  private seedData(): void {
    const items: InventoryItem[] = [
      {
        productId: "PROD-001",
        name: 'MacBook Pro 16"',
        stock: 50,
        reservedStock: 0,
      },
      {
        productId: "PROD-002",
        name: "iPhone 16 Pro",
        stock: 200,
        reservedStock: 0,
      },
      {
        productId: "PROD-003",
        name: "Sony WH-1000XM5 Headphones",
        stock: 150,
        reservedStock: 0,
      },
      {
        productId: "PROD-004",
        name: "Mechanical Keyboard MX Keys",
        stock: 75,
        reservedStock: 0,
      },
      {
        productId: "PROD-005",
        name: 'LG UltraWide Monitor 34"',
        stock: 30,
        reservedStock: 0,
      },
    ];

    for (const item of items) {
      this.products.set(item.productId, item);
    }
  }

  /**
   * Get a product by ID. Returns undefined if not found.
   */
  getProduct(productId: string): InventoryItem | undefined {
    return this.products.get(productId);
  }

  /**
   * Check available stock (total stock minus reserved stock).
   * WHY subtract reserved? Reserved stock is "promised" to pending orders.
   */
  getAvailableStock(productId: string): number {
    const product = this.products.get(productId);
    if (!product) return 0;
    return product.stock - product.reservedStock;
  }

  /**
   * Reserve stock for a product. Returns the reservation or null if unavailable.
   *
   * WHY atomic? In production with a DB, this would be a single transaction:
   * BEGIN → SELECT FOR UPDATE → UPDATE → INSERT reservation → COMMIT
   * This prevents two concurrent requests from reserving the same stock.
   *
   * In-memory: JavaScript is single-threaded, so this is naturally atomic.
   * But in production with async DB calls, you MUST use transactions.
   */
  reserveStock(
    productId: string,
    quantity: number,
    requestId: string
  ): Reservation | null {
    const product = this.products.get(productId);
    if (!product) return null;

    const available = product.stock - product.reservedStock;
    if (available < quantity) return null;

    // Atomically reserve the stock
    product.reservedStock += quantity;

    // Create a reservation record
    const reservation: Reservation = {
      reservationId: `RSV-${Date.now()}-${requestId.slice(0, 8)}`,
      productId,
      quantity,
      createdAt: new Date(),
    };

    this.reservations.set(reservation.reservationId, reservation);
    return reservation;
  }

  /**
   * Get all products (for debugging/health checks).
   */
  getAllProducts(): InventoryItem[] {
    return Array.from(this.products.values());
  }
}

// Singleton instance — same store shared across all gRPC handlers
export const inventoryStore = new InventoryStore();
