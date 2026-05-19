export function hasIntegrationEnvironment(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
}
