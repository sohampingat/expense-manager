import { loadEnv, type Env } from './env.js';

let cachedEnv: Env | null = null;

export function getConfig(): Env {
  if (cachedEnv === null) {
    cachedEnv = loadEnv(process.env);
  }

  return cachedEnv;
}
