import type { PrismaClient } from '@prisma/client';

export interface TenancyRepository {
  findBySlug(prisma: PrismaClient, slug: string): Promise<{
    id: string;
    slug: string;
    status: string;
  } | null>;
}

export class PrismaTenancyRepository implements TenancyRepository {
  async findBySlug(prisma: PrismaClient, slug: string) {
    return prisma.tenant.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        status: true
      }
    });
  }
}
