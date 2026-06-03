import { randomUUID } from 'node:crypto';

/** Propagate async correlation: prefer upstream correlation, else allocate. */
export function nextCorrelationId(existing?: string | null): string {
  if (existing && existing.trim().length > 0) {
    return existing.trim();
  }
  return randomUUID();
}
