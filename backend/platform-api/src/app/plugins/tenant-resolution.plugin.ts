import fp from 'fastify-plugin';
import { TenantResolutionError } from '../../shared/auth/auth-errors.js';

export default fp(async (app) => {
  app.decorateRequest('resolveTenantContext', async function resolveTenantContext() {
    const slugHeader = this.headers['x-tenant-slug'];
    const tenantSlug = Array.isArray(slugHeader) ? slugHeader[0] : slugHeader;

    if (!tenantSlug) {
      throw new TenantResolutionError('x-tenant-slug header is required');
    }

    const tenant = await app.prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: {
        id: true,
        slug: true,
        status: true
      }
    });

    if (!tenant) {
      throw new TenantResolutionError('Tenant slug not found');
    }

    if (tenant.status !== 'active') {
      throw new TenantResolutionError('Tenant is not active');
    }

    this.ctx.resolvedTenant = {
      tenantId: tenant.id,
      slug: tenant.slug,
      status: tenant.status
    };
    this.ctx.tenantId = tenant.id;
  });
});
