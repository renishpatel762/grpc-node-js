// =============================================================================
// order-schema.ts — Request Validation with Zod
// =============================================================================
// WHY ZOD?
// - TypeScript-first: Infers types from schemas (no duplicate type definitions)
// - Runtime validation: Catches invalid data BEFORE it reaches business logic
// - Great error messages: Detailed, structured validation errors
// - Composable: Schemas can be combined, extended, and transformed
//
// WHY VALIDATE ON THE SERVER?
// Never trust client input — even from your own frontend.
// Validation prevents:
// - SQL injection (when using a real DB)
// - Invalid state in your system
// - Cryptic errors deep in your business logic
// - Security vulnerabilities
// =============================================================================

import { z } from "zod";

/**
 * Schema for POST /orders request body.
 *
 * Each field has constraints that match real-world business rules:
 * - productId: Non-empty string (matches inventory product IDs)
 * - quantity: Positive integer, max 100 (prevents unreasonable orders)
 * - customerName: 1-200 characters (prevents empty or absurdly long names)
 */
export const CreateOrderSchema = z.object({
  productId: z
    .string({ required_error: "productId is required" })
    .min(1, "productId cannot be empty")
    .describe("The product ID to order (e.g., 'PROD-001')"),

  quantity: z
    .number({ required_error: "quantity is required" })
    .int("quantity must be an integer")
    .positive("quantity must be positive")
    .max(100, "quantity cannot exceed 100 per order")
    .describe("Number of units to order"),

  customerName: z
    .string({ required_error: "customerName is required" })
    .min(1, "customerName cannot be empty")
    .max(200, "customerName cannot exceed 200 characters")
    .describe("Name of the customer placing the order"),
});

/**
 * TypeScript type inferred from the schema.
 * No need to manually define interfaces — Zod does it for you!
 */
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;
