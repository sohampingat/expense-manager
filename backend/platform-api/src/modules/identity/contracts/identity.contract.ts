export interface SessionLookupResult {
  sessionId: string;
  tenantId: string;
  userId: string;
  expiresAt: Date;
}

export interface IdentityAuthorizationSnapshot {
  principal: {
    userId: string;
    sessionId: string;
  };
  session: SessionLookupResult;
  authorization: {
    permissions: string[];
    authzVersion: string;
    supportMode: boolean;
    supportModeExpiresAt: string | null;
    supportModeReason: string | null;
    delegatedByUserId: string | null;
    delegationId: string | null;
  };
}

export interface IdentityContract {
  authenticateRequest(input: {
    tokenTenantId: string;
    userId: string;
    sessionId: string;
    isPlatformAdmin: boolean;
    supportMode: boolean;
    supportModeExpiresAt: string | null;
    supportModeReason: string | null;
    delegatedByUserId: string | null;
  }): Promise<IdentityAuthorizationSnapshot>;
}
