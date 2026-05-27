import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env file
dotenv.config();

const configSchema = z.object({
  PORT: z.coerce.number().default(3000),
  INVENTORY_SERVICE_URL: z.string().default('localhost:50051'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables for order-service:', parsed.error.format());
  process.exit(1);
}

export const config = parsed.data;
