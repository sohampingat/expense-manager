import pino from 'pino';
import { getConfig } from '../config/app-config.js';

export function createLogger() {
  const config = getConfig();

  return pino({
    level: config.LOG_LEVEL,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.token',
        '*.refreshToken',
        '*.secret'
      ],
      censor: '[REDACTED]'
    },
    base: {
      service: config.OTEL_SERVICE_NAME,
      environment: config.NODE_ENV
    },
    timestamp: pino.stdTimeFunctions.isoTime
  });
}
