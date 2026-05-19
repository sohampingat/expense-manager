import type { FastifyInstance } from 'fastify';

export interface BackendModule {
  name: string;
  register(app: FastifyInstance): Promise<void>;
}
