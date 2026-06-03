import type { Logger } from 'pino';

export interface WorkerLogFields {
  tenantId?: string;
  correlationId?: string;
  causationId?: string | null;
  outboxMessageId?: string;
  attempt?: number;
  handler?: string;
  eventType?: string;
}

export function childWorkerLogger(base: Logger, fields: WorkerLogFields): Logger {
  return base.child({
    component: 'worker',
    ...fields
  });
}
