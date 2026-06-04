import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import { AuthenticationError } from '../../shared/auth/auth-errors.js';
import { getConfig } from '../../shared/config/app-config.js';

/**
 * Fixed UUIDs that must match scripts/seed-platform-api.js.
 * Only used in non-production mode to bridge legacy auth-service tokens.
 */
const DEV_SEED = {
  TENANT_ID:  '00000000-0000-7000-8000-000000000001',
  USER_ID:    '00000000-0000-7000-8000-000000000002',
  SESSION_ID: '00000000-0000-7000-8000-000000000003',
} as const;

export default fp(async (app) => {
  const config = getConfig();
  const isPemKey = config.JWT_PRIVATE_KEY.includes('BEGIN');
  const algorithm = isPemKey ? 'RS256' : 'HS256';

  await app.register(fastifyJwt as any, {
    secret: isPemKey
      ? {
          private: config.JWT_PRIVATE_KEY,
          public: config.JWT_PUBLIC_KEY
        }
      : config.JWT_PRIVATE_KEY,
    sign: {
      algorithm,
      issuer: config.JWT_ISSUER,
      audience: config.JWT_AUDIENCE
    },
    verify: {
      algorithms: [algorithm],
      // Relax issuer/audience in non-production so legacy auth-service tokens
      // (which carry no iss/aud) are accepted during local development.
      ...(config.NODE_ENV === 'production'
        ? { issuer: config.JWT_ISSUER, audience: config.JWT_AUDIENCE }
        : {})
    }
  });

  app.decorateRequest('authenticate', async function authenticate() {
    await this.jwtVerify();

    // Support both native platform tokens { sub, sid, tenantId }
    // and legacy auth-service tokens { id, orgId, role } for local dev.
    const raw = this.user as {
      // native
      sub?: string;
      sid?: string;
      adm?: boolean;
      tenantId?: string;
      // legacy (auth-service)
      id?: number | string;
      orgId?: number | string;
      role?: string;
    };

    const isLegacyToken = !raw.sub && (raw.id !== undefined || raw.orgId !== undefined);

    let userId: string;
    let tenantId: string;
    let sid: string;

    if (isLegacyToken && config.NODE_ENV !== 'production') {
      // Map legacy integer IDs to the fixed UUIDs seeded by scripts/seed-platform-api.js.
      // This allows the session/user lookup in the identity service to succeed.
      userId   = DEV_SEED.USER_ID;
      tenantId = DEV_SEED.TENANT_ID;
      sid      = DEV_SEED.SESSION_ID;
    } else {
      userId   = raw.sub   ?? String(raw.id   ?? '');
      tenantId = raw.tenantId ?? String(raw.orgId ?? '');
      sid      = raw.sid   ?? DEV_SEED.SESSION_ID;
    }

    if (!userId || !tenantId) {
      throw new AuthenticationError('Authenticated tenant token is missing tenantId');
    }

    this.ctx.principal = {
      userId,
      sessionId: sid,
      tokenType: 'access'
    };
    this.ctx.isPlatformAdmin = raw.adm === true;
    this.ctx.tokenTenantId = tenantId;
  });
});
