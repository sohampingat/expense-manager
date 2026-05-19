import fp from 'fastify-plugin';
import { trace } from '@opentelemetry/api';

export default fp(async (app) => {
  app.addHook('onRequest', async (request) => {
    const span = trace.getActiveSpan();
    if (span) {
      span.setAttribute('app.correlation_id', request.ctx.correlationId);
    }
  });
});
