import type { PrismaClient } from '@prisma/client';
import { TenantResolutionError } from '../../../shared/auth/auth-errors.js';
import type { TenancyContract } from '../contracts/tenancy.contract.js';
import type { TenancyRepository } from '../infrastructure/repositories/tenancy.repository.js';

export class TenancyService implements TenancyContract {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly repo: TenancyRepository
  ) {}

  async resolveBySlugOrThrow(slug: string) {
    const tenant = await this.repo.findBySlug(this.prisma, slug);

    if (!tenant) {
      throw new TenantResolutionError('Tenant slug not found');
    }

    if (tenant.status !== 'active') {
      throw new TenantResolutionError('Tenant is not active');
    }

    return {
      tenantId: tenant.id,
      slug: tenant.slug,
      status: tenant.status
    };
  }
}
