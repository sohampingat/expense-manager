import fp from 'fastify-plugin';
import { AppError } from '../../shared/errors/app-error.js';

export default fp(async (app) => {
  app.setErrorHandler((error, request, reply) => {
    const logger = app.appLogger.child({
      correlationId: request.ctx?.correlationId,
      tenantId: request.ctx?.tenantId,
      userId: request.ctx?.principal?.userId
    });

    if (error instanceof AppError) {
      logger.warn({ err: error, code: error.code }, 'application error');
      reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          correlationId: request.ctx?.correlationId
        }
      });
      return;
    }

    // Handle standard Fastify / HTTP errors (e.g., validation, JWT auth errors)
    const err = error as any;
    const statusCode = err.statusCode || 500;
    if (statusCode < 500) {
      logger.warn({ err: error }, 'request validation or auth error');
      reply.status(statusCode).send({
        error: {
          code: err.code || 'BAD_REQUEST',
          message: err.message,
          correlationId: request.ctx?.correlationId
        }
      });
      return;
    }

    logger.error({ err: error }, 'unhandled error');
    reply.status(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        correlationId: request.ctx?.correlationId
      }
    });
  });
});
