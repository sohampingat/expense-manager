export interface VendorSummary {
  id: string;
  tenantId: string;
  canonicalName: string;
  displayName: string;
  vendorCode: string | null;
  status: string;
  countryCode: string | null;
  version: number;
}

export interface CreateVendorCommand {
  canonicalName: string;
  displayName: string;
  vendorCode?: string | null;
  status: 'active' | 'inactive' | 'suspended';
  countryCode?: string | null;
}

export interface UpdateVendorCommand {
  id: string;
  version: number;
  displayName: string;
  countryCode?: string | null;
}

export interface ChangeVendorStatusCommand {
  id: string;
  version: number;
  status: 'active' | 'inactive' | 'suspended';
  reason?: string | null;
}

/** Required for vendor HTTP mutations: ties idempotency records to method + path + body hash. */
export interface VendorMutationIdempotency {
  idempotencyKey: string;
  requestMethod: string;
  requestPath: string;
  requestHash: string;
}
