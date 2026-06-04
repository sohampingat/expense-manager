import type { FastifyInstance } from 'fastify';
import { AppError } from '../../../../shared/errors/app-error.js';
import type { LoginService } from '../../application/login.service.js';

interface RegisterLoginRoutesInput {
  app: FastifyInstance;
  loginService: LoginService;
}

/**
 * Public authentication route — no auth guard, rate limiting applies via plugin.
 *
 * POST /api/auth/login
 *   Body: { email, password, tenantSlug }
 *   Returns: { token, sessionId, userId, tenantId, expiresAt }
 *
 * Security notes:
 * - Uses constant-time bcrypt compare in LoginService (prevents timing enumeration).
 * - Does NOT distinguish between bad email and bad password in the 401 response.
 * - Tenant must be 'active' or login is rejected (403).
 * - JWT is signed with the configured private key (RS256 if PEM, HS256 otherwise).
 */
export async function registerLoginRoutes(input: RegisterLoginRoutesInput): Promise<void> {
  const { app, loginService } = input;

  app.post('/api/auth/login', async (request, reply) => {
    const body = request.body as {
      email?: unknown;
      password?: unknown;
      tenantSlug?: unknown;
    };

    if (
      typeof body.email !== 'string' || !body.email.trim() ||
      typeof body.password !== 'string' || !body.password ||
      typeof body.tenantSlug !== 'string' || !body.tenantSlug.trim()
    ) {
      throw new AppError(
        'VALIDATION_ERROR',
        400,
        'email, password, and tenantSlug are required'
      );
    }

    const result = await loginService.login({
      email: body.email.trim(),
      password: body.password,
      tenantSlug: body.tenantSlug.trim(),
      correlationId: request.ctx.correlationId
    });

    // Sign JWT using the platform-api's configured key material.
    // Payload follows the native platform token shape: { sub, sid, tenantId }.
    const token = app.jwt.sign(
      {
        sub: result.userId,
        sid: result.sessionId,
        tenantId: result.tenantId,
        adm: false
      },
      {
        expiresIn: Math.floor((result.expiresAt.getTime() - Date.now()) / 1000)
      }
    );

    return reply.status(200).send({
      token,
      sessionId: result.sessionId,
      userId: result.userId,
      tenantId: result.tenantId,
      tenantSlug: result.tenantSlug,
      expiresAt: result.expiresAt.toISOString()
    });
  });
}
