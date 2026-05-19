import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { AppError } from '../errors/app-error.js';
import type { IdempotencyRepository } from './idempotency.repository.js';

export class IdempotencyInProgressError extends AppError {
  constructor() {
    super('IDEMPOTENCY_IN_PROGRESS', 409, 'A matching request is already in progress');
  }
}

export class IdempotencyKeyConflictError extends AppError {
  constructor() {
    super('IDEMPOTENCY_CONFLICT', 409, 'Idempotency-Key was reused with a different request payload');
  }
}

export function buildRequestHash(input: {
  method: string;
  path: string;
  body: unknown;
}): string {
  return createHash('sha256')
    .update(JSON.stringify(input))
    .digest('hex');
}

export class IdempotencyService {
  constructor(private readonly repo: IdempotencyRepository) {}

  async begin(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      idempotencyKey: string;
      requestMethod: string;
      requestPath: string;
      requestHash: string;
      createdBy: string | null;
    }
  ) {
    const existing = await this.repo.findByKey(tx, {
      tenantId: input.tenantId,
      idempotencyKey: input.idempotencyKey
    });

    if (existing && existing.status === 'completed') {
      if (existing.requestHash === input.requestHash) {
        return {
          kind: 'replay' as const,
          record: existing
        };
      }

      throw new IdempotencyKeyConflictError();
    }

    if (existing) {
      throw new IdempotencyInProgressError();
    }

    const record = await this.repo.createInProgress(tx, input);

    return {
      kind: 'created' as const,
      record
    };
  }

  async complete(
    tx: Prisma.TransactionClient,
    input: {
      id: string;
      version: number;
      responseStatusCode: number;
      responseBody: Record<string, unknown>;
      updatedBy: string | null;
    }
  ) {
    await this.repo.markCompleted(tx, input);
  }
}
