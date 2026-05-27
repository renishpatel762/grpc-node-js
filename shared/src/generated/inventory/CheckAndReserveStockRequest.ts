// Original file: ../proto/inventory.proto


export interface CheckAndReserveStockRequest {
  'productId'?: (string);
  'quantity'?: (number);
  'orderId'?: (string);
}

export interface CheckAndReserveStockRequest__Output {
  'productId': (string);
  'quantity': (number);
  'orderId': (string);
}
