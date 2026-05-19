export interface ResolvedTenantContract {
  tenantId: string;
  slug: string;
  status: string;
}

export interface TenancyContract {
  resolveBySlugOrThrow(slug: string): Promise<ResolvedTenantContract>;
}
