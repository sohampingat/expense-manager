import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../src/shared/testing/test-app.js';
import { hasIntegrationEnvironment } from '../setup/test-env.js';

const maybeDescribe = hasIntegrationEnvironment() ? describe : describe.skip;

maybeDescribe('request context', () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns correlation id header', async () => {
    const res = await app.inject({ method: 'GET', url: '/health/live' });
    expect(res.headers['x-correlation-id']).toBeTruthy();
  });
});
