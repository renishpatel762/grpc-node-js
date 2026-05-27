// Original file: ../proto/inventory.proto


export interface CheckAndReserveStockResponse {
  'available'?: (boolean);
  'reserved'?: (boolean);
  'message'?: (string);
  'updatedStock'?: (number);
}

export interface CheckAndReserveStockResponse__Output {
  'available': (boolean);
  'reserved': (boolean);
  'message': (string);
  'updatedStock': (number);
}
