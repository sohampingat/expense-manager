/**
 * Phase 5A barrel — **import only** from here outside this folder (see README.md).
 */
export type {
  AsyncActorContext,
  DomainEvent,
  InboxEventEnvelope,
  InboxEventMetadata,
  InboxHandler,
  OutboxEventEnvelope,
  OutboxEventMetadata,
  OutboxProcessor,
  PolicyEvaluationResult,
  RetryClassification,
  VendorDomainEvent,
  VendorDomainEventType,
  WorkerContext
} from './async-contracts.js';
export { VENDOR_DOMAIN_EVENT_TYPES } from './async-contracts.js';
export { runWorkerTransaction } from './worker-transaction.js';
export type { RunWorkerTransactionInput } from './worker-transaction.js';
