/**
 * Worker execution identity mirrors HTTP RLS inputs: tenant + user + platform-admin flag.
 * `kind` documents why this identity was chosen (audit / observability only).
 */
export type WorkerActorKind = 'system' | 'delegated' | 'replay' | 'migration';

export interface WorkerExecutionContext {
  kind: WorkerActorKind;
  /** Effective tenant for RLS session variables. */
  tenantId: string;
  /** User id for `app.user_id` when acting as a person; null for pure system jobs. */
  userId: string | null;
  isPlatformAdmin: boolean;
  delegatedByUserId?: string | null;
  delegationId?: string | null;
}
