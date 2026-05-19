import type { Prisma } from '@prisma/client';

export interface RlsContextInput {
  tenantId: string;
  userId: string | null;
  isPlatformAdmin: boolean;
}

export async function setRlsContext(
  tx: Prisma.TransactionClient,
  input: RlsContextInput
): Promise<void> {
  await tx.$executeRaw`SELECT set_config('app.tenant_id', ${input.tenantId}, true)`;
  await tx.$executeRaw`SELECT set_config('app.user_id', ${input.userId ?? ''}, true)`;
  await tx.$executeRaw`SELECT set_config('app.is_platform_admin', ${String(input.isPlatformAdmin)}, true)`;
}
