/** Delay before retry after dispatch attempt `attemptCount` failed (1-based). */
export const OUTBOX_RETRY_BACKOFF_MS = [5_000, 30_000, 120_000, 600_000, 3_600_000] as const;

/** After this many failed dispatch attempts the message is dead-lettered (never deleted). */
export const OUTBOX_MAX_FAILED_DISPATCH_ATTEMPTS = OUTBOX_RETRY_BACKOFF_MS.length + 1;

export function backoffAfterFailedAttempt(attemptCount: number): number | null {
  if (attemptCount < 1 || attemptCount > OUTBOX_RETRY_BACKOFF_MS.length) {
    return null;
  }
  return OUTBOX_RETRY_BACKOFF_MS[attemptCount - 1] ?? null;
}

export function shouldDeadLetterAfterFailure(attemptCount: number): boolean {
  return attemptCount >= OUTBOX_MAX_FAILED_DISPATCH_ATTEMPTS;
}

export function classifyOutboxError(err: unknown): 'retryable' | 'terminal' {
  if (isPrismaRetryable(err)) {
    return 'retryable';
  }

  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  if (/ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up/i.test(msg)) {
    return 'retryable';
  }

  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: string }).code ?? '');
    if (code === 'P2034' || code === '40P01') {
      return 'retryable';
    }
  }

  return 'terminal';
}

function isPrismaRetryable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === 'P2034';
}
