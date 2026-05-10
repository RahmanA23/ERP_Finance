// ============================================================================
// Application Configuration — Centralized, type-safe, environment-driven
// ============================================================================

function env(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  return raw ? parseInt(raw, 10) : fallback;
}

function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === null) return fallback;
  return raw === "true" || raw === "1";
}

export const config = {
  nodeEnv: env("NODE_ENV", "development"),
  isDev: env("NODE_ENV", "development") === "development",
  isProd: env("NODE_ENV", "development") === "production",

  app: {
    name: "Finance ERP",
    url: env("NEXTAUTH_URL", "http://localhost:3000"),
    port: envInt("PORT", 3000),
  },

  db: {
    url: env("DATABASE_URL"),
  },

  auth: {
    secret: env("NEXTAUTH_SECRET"),
    jwtMaxAge: 7 * 24 * 60 * 60,
    sessionUpdateAge: 15 * 60,
    bcryptRounds: 12,
    lockoutThreshold: 5,
    lockoutDurationMs: 15 * 60 * 1000,
  },

  redis: {
    url: env("REDIS_URL", "redis://localhost:6379"),
    enabled: envBool("REDIS_ENABLED", false),
    keyPrefix: "fin:",
  },

  queue: {
    url: env("RABBITMQ_URL", "amqp://localhost:5672"),
    enabled: envBool("RABBITMQ_ENABLED", false),
    retryMaxAttempts: 5,
    retryDelayMs: 1000,
    deadLetterExchange: "dlx",
  },

  smtp: {
    host: env("SMTP_HOST", ""),
    port: envInt("SMTP_PORT", 587),
    user: env("SMTP_USER", ""),
    pass: env("SMTP_PASS", ""),
    from: env("SMTP_FROM", "noreply@finance-erp.com"),
  },

  aws: {
    region: env("AWS_REGION", "us-east-1"),
    s3Bucket: env("AWS_S3_BUCKET", ""),
  },

  pagination: {
    defaultPageSize: 20,
    maxPageSize: 100,
  },

  rateLimit: {
    loginWindowMs: 15 * 60 * 1000,
    loginMaxAttempts: 5,
    generalWindowMs: 15 * 60 * 1000,
    generalMaxRequests: 100,
  },

  monitoring: {
    sentryDsn: env("SENTRY_DSN", ""),
    logLevel: env("LOG_LEVEL", "info"),
  },
} as const;

export type Config = typeof config;
