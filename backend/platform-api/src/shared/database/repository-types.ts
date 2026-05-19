import type { Prisma, PrismaClient } from '@prisma/client';

export type DbExecutor = PrismaClient | Prisma.TransactionClient;

export interface RepositoryContext {
  exec: DbExecutor;
}
