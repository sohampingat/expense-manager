import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * Logical actor driving async / worker work (distinct from RLS principal — see `runWorkerTransaction` input).
 */
export type AsyncActorContext =
  | { kind: 'system'; label?: string }
  | {
      kind: 'delegated';
      actorUserId: string;
      delegatorUserId: string;
      delegationId: string | null;
    }
  | { kind: 'replay'; originalOutboxMessageId: string; actorUserId: string | null }
  | { kind: 'migration'; batchId: string; actorUserId: string | null };

export type RetryClassification = 'retryable' | 'non_retryable';

export type PolicyEvaluationResult =
  | { allowed: true }
  | {
      allowed: false;
      reason: string;
      classification?: RetryClassification;
    };

/** Metadata persisted alongside outbox rows and mirrored on envelopes. */
export interface OutboxEventMetadata extends Record<string, unknown> {
  actorUserId?: string | null;
  supportMode?: boolean;
  supportModeExpiresAt?: string | null;
  supportModeReason?: string | null;
  authzVersion?: string | null;
  correlationId?: string | null;
}

export interface OutboxEventEnvelope<TPayload = Record<string, unknown>> {
  tenantId: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  eventVersion: number;
  payload: TPayload;
  correlationId: string | null;
  causationId: string | null;
  metadata: OutboxEventMetadata;
}

export interface InboxEventMetadata extends Record<string, unknown> {
  actorUserId?: string | null;
  supportMode?: boolean;
  authzVersion?: string | null;
  correlationId?: string | null;
}

export interface InboxEventEnvelope<TPayload = Record<string, unknown>> {
  tenantId: string;
  source: string;
  externalEventId: string;
  payload: TPayload | null;
  metadata: InboxEventMetadata;
  receivedAt: string;
  correlationId: string | null;
  causationId: string | null;
}

/** Generic domain event (transport-agnostic). */
export type DomainEvent<TType extends string = string, TPayload = unknown> = {
  type: TType;
  payload: TPayload;
  occurredAt: string;
};

export const VENDOR_DOMAIN_EVENT_TYPES = [
  'vendor.created',
  'vendor.updated',
  'vendor.status.changed',
  'vendor.deleted',
  'vendor.reactivated'
] as const;

export type VendorDomainEventType = (typeof VENDOR_DOMAIN_EVENT_TYPES)[number];

export type VendorDomainEvent =
  | DomainEvent<'vendor.created', { vendorId: string; displayName: string; status: string }>
  | DomainEvent<
      'vendor.updated',
      { vendorId: string; patchKeys: string[]; version: number }
    >
  | DomainEvent<
      'vendor.status.changed',
      { vendorId: string; fromStatus: string; toStatus: string; reason?: string | null }
    >
  | DomainEvent<'vendor.deleted', { vendorId: string; deletedAt: string }>
  | DomainEvent<'vendor.reactivated', { vendorId: string; status: string }>;

export type OutboxProcessor<TEnvelope extends OutboxEventEnvelope = OutboxEventEnvelope> = (
  envelope: TEnvelope,
  ctx: WorkerContext
) => Promise<void>;

export interface InboxHandler<TPayload = Record<string, unknown>> {
  readonly source: string;
  handle(
    envelope: InboxEventEnvelope<TPayload>,
    ctx: WorkerContext
  ): Promise<PolicyEvaluationResult | void>;
}

/**
 * Context available inside `runWorkerTransaction` (and passed to processor/handler contracts).
 */
export interface WorkerContext {
  tenantId: string;
  correlationId: string;
  causationId: string | null;
  asyncActor: AsyncActorContext;
  prisma: PrismaClient;
  tx: Prisma.TransactionClient;
}
