// Original file: ../proto/inventory.proto

import type * as grpc from '@grpc/grpc-js'
import type { MethodDefinition } from '@grpc/proto-loader'
import type { CheckAndReserveStockRequest as _inventory_CheckAndReserveStockRequest, CheckAndReserveStockRequest__Output as _inventory_CheckAndReserveStockRequest__Output } from '../inventory/CheckAndReserveStockRequest';
import type { CheckAndReserveStockResponse as _inventory_CheckAndReserveStockResponse, CheckAndReserveStockResponse__Output as _inventory_CheckAndReserveStockResponse__Output } from '../inventory/CheckAndReserveStockResponse';

export interface InventoryServiceClient extends grpc.Client {
  CheckAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, metadata: grpc.Metadata, options: grpc.CallOptions, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  CheckAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, metadata: grpc.Metadata, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  CheckAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, options: grpc.CallOptions, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  CheckAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  checkAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, metadata: grpc.Metadata, options: grpc.CallOptions, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  checkAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, metadata: grpc.Metadata, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  checkAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, options: grpc.CallOptions, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  checkAndReserveStock(argument: _inventory_CheckAndReserveStockRequest, callback: grpc.requestCallback<_inventory_CheckAndReserveStockResponse__Output>): grpc.ClientUnaryCall;
  
}

export interface InventoryServiceHandlers extends grpc.UntypedServiceImplementation {
  CheckAndReserveStock: grpc.handleUnaryCall<_inventory_CheckAndReserveStockRequest__Output, _inventory_CheckAndReserveStockResponse>;
  
}

export interface InventoryServiceDefinition extends grpc.ServiceDefinition {
  CheckAndReserveStock: MethodDefinition<_inventory_CheckAndReserveStockRequest, _inventory_CheckAndReserveStockResponse, _inventory_CheckAndReserveStockRequest__Output, _inventory_CheckAndReserveStockResponse__Output>
}
