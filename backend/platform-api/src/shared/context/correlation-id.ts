import { randomUUID } from 'node:crypto';

export function resolveCorrelationId(input?: string): string {
  return input && input.trim().length > 0 ? input : randomUUID();
}
