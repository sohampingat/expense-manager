import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(4010),

  DATABASE_URL: z.string().min(1),
  DATABASE_DIRECT_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().min(1),

  JWT_PUBLIC_KEY: z.string().min(1),
  JWT_PRIVATE_KEY: z.string().min(1),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  OTEL_ENABLED: z.coerce.boolean().default(false),
  OTEL_SERVICE_NAME: z.string().default('expense-platform-api'),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),

  /** Upper bound for platform-admin support-mode window (seconds). */
  SUPPORT_MODE_MAX_TTL_SECONDS: z.coerce.number().int().positive().max(24 * 60 * 60).default(900),

  /**
   * Bump when permission catalog seed/migrations change so `authzVersion` shifts without relying on DB reads alone.
   * Keep in sync with deploy pipelines that alter RBAC rows outside tenant-scoped tables.
   */
  AUTHZ_POLICY_VERSION: z.string().min(1).default('1')
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(rawEnv: NodeJS.ProcessEnv): Env {
  return envSchema.parse(rawEnv);
}
