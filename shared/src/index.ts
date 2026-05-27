import path from 'path';

// Export the absolute path to the proto file so services can load it reliably
export const INVENTORY_PROTO_PATH = path.resolve(__dirname, '../../proto/inventory.proto');

// Re-export all generated TypeScript typings
export * from './generated/inventory';
export * from './generated/inventory/CheckAndReserveStockRequest';
export * from './generated/inventory/CheckAndReserveStockResponse';
export * from './generated/inventory/InventoryService';
