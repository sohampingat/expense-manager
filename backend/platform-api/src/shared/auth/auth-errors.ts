import { AppError } from '../errors/app-error.js';

export class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super('AUTHENTICATION_REQUIRED', 401, message);
  }
}

export class AuthorizationError extends AppError {
  constructor(message = 'Forbidden') {
    super('FORBIDDEN', 403, message);
  }
}

export class TenantResolutionError extends AppError {
  constructor(message = 'Tenant could not be resolved') {
    super('TENANT_RESOLUTION_FAILED', 400, message);
  }
}
