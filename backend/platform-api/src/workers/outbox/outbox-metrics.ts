export interface OutboxMetricsSnapshot {
  lagMsAvg: number;
  batchesProcessed: number;
  messagesProcessed: number;
  messagesDeadLettered: number;
  messagesRetried: number;
  lastBatchDurationMs: number;
  lastHeartbeatAt: number;
}

const state = {
  lagSamples: [] as number[],
  batchesProcessed: 0,
  messagesProcessed: 0,
  messagesDeadLettered: 0,
  messagesRetried: 0,
  lastBatchDurationMs: 0,
  lastHeartbeatAt: Date.now()
};

export function recordOutboxLagMs(lagMs: number): void {
  state.lagSamples.push(lagMs);
  if (state.lagSamples.length > 500) {
    state.lagSamples.splice(0, state.lagSamples.length - 500);
  }
}

export function recordOutboxBatch(durationMs: number, processed: number, deadLettered: number, retried: number): void {
  state.batchesProcessed += 1;
  state.messagesProcessed += processed;
  state.messagesDeadLettered += deadLettered;
  state.messagesRetried += retried;
  state.lastBatchDurationMs = durationMs;
}

export function recordOutboxHeartbeat(): void {
  state.lastHeartbeatAt = Date.now();
}

export function getOutboxMetricsSnapshot(): OutboxMetricsSnapshot {
  const avg =
    state.lagSamples.length === 0
      ? 0
      : state.lagSamples.reduce((a, b) => a + b, 0) / state.lagSamples.length;

  return {
    lagMsAvg: avg,
    batchesProcessed: state.batchesProcessed,
    messagesProcessed: state.messagesProcessed,
    messagesDeadLettered: state.messagesDeadLettered,
    messagesRetried: state.messagesRetried,
    lastBatchDurationMs: state.lastBatchDurationMs,
    lastHeartbeatAt: state.lastHeartbeatAt
  };
}

export function resetOutboxMetricsForTests(): void {
  state.lagSamples.length = 0;
  state.batchesProcessed = 0;
  state.messagesProcessed = 0;
  state.messagesDeadLettered = 0;
  state.messagesRetried = 0;
  state.lastBatchDurationMs = 0;
  state.lastHeartbeatAt = Date.now();
}
