// =============================================================================
// proto-loader.ts — Protobuf File Loader Utility
// =============================================================================
// WHY: @grpc/proto-loader reads .proto files at runtime and converts them
// into JavaScript objects that @grpc/grpc-js can use to create servers/clients.
//
// DYNAMIC vs STATIC loading:
// - DYNAMIC (what we use): Load .proto at runtime — simpler setup, no build step
// - STATIC (production): Use protoc to generate TypeScript files — better types
//
// For learning, dynamic loading is perfect. For production, switch to static.
// =============================================================================

import path from "node:path";
import { fileURLToPath } from "node:url";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

// Resolve the proto directory relative to the project root
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTO_DIR = path.resolve(__dirname, "../../proto");

/**
 * Load a .proto file and return the gRPC package definition.
 *
 * Options explained:
 * - keepCase: Preserve field names as-is (don't convert to camelCase)
 * - longs: Represent int64 as strings (JS numbers lose precision above 2^53)
 * - enums: Represent enums as strings (more readable in logs)
 * - defaults: Include default values for missing fields
 * - oneofs: Support oneof fields
 */
export function loadProto(protoFileName: string): grpc.GrpcObject {
  const protoPath = path.join(PROTO_DIR, protoFileName);

  const packageDefinition = protoLoader.loadSync(protoPath, {
    keepCase: false, // Convert snake_case to camelCase (JS convention)
    longs: String, // int64 → string (prevents precision loss)
    enums: String, // Enum values → string names
    defaults: true, // Include default values in responses
    oneofs: true, // Support oneof fields
  });

  return grpc.loadPackageDefinition(packageDefinition);
}
