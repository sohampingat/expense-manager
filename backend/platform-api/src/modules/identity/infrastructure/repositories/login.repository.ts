import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';

export interface LoginCredentialRecord {
  userId: string;
  tenantId: string;
  passwordHash: string;
  status: string;
}

export interface LoginRepository {
  findByEmailAndTenant(
    tx: Prisma.TransactionClient,
    input: { email: string; tenantId: string }
  ): Promise<LoginCredentialRecord | null>;

  createSession(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      userId: string;
      expiresAt: Date;
      createdBy: string;
      sessionTokenHash?: string;
    }
  ): Promise<{ id: string }>;
}

export class PrismaLoginRepository implements LoginRepository {
  async findByEmailAndTenant(
    tx: Prisma.TransactionClient,
    input: { email: string; tenantId: string }
  ): Promise<LoginCredentialRecord | null> {
    const user = await tx.user.findFirst({
      where: {
        email: input.email,
        tenantId: input.tenantId,
        deletedAt: null
      },
      select: {
        id: true,
        tenantId: true,
        passwordHash: true,
        status: true
      }
    });

    if (!user || !user.passwordHash) return null;

    return {
      userId: user.id,
      tenantId: user.tenantId,
      passwordHash: user.passwordHash,
      status: user.status
    };
  }

  async createSession(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      userId: string;
      expiresAt: Date;
      createdBy: string;
      sessionTokenHash?: string;
    }
  ): Promise<{ id: string }> {
    const session = await tx.userSession.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        sessionTokenHash: input.sessionTokenHash || randomUUID(),
        expiresAt: input.expiresAt,
        createdBy: input.createdBy
      },
      select: { id: true }
    });

    return { id: session.id };
  }
}
