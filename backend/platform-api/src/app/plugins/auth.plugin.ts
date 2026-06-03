import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import { AuthenticationError } from '../../shared/auth/auth-errors.js';
import { getConfig } from '../../shared/config/app-config.js';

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
      issuer: config.JWT_ISSUER,
      audience: config.JWT_AUDIENCE
    }
  });

  app.decorateRequest('authenticate', async function authenticate() {
    await this.jwtVerify();

    const payload = this.user as { sub: string; sid: string; adm?: boolean; tenantId?: string };

    if (!payload.tenantId) {
      throw new AuthenticationError('Authenticated tenant token is missing tenantId');
    }

    this.ctx.principal = {
      userId: payload.sub,
      sessionId: payload.sid,
      tokenType: 'access'
    };
    this.ctx.isPlatformAdmin = payload.adm === true;
    this.ctx.tokenTenantId = payload.tenantId;
  });
});
