import { AppError } from '../../../shared/errors/app-error.js';

export class VendorIllegalTransitionError extends AppError {
  constructor(message: string) {
    super('VENDOR_ILLEGAL_TRANSITION', 409, message);
  }
}

export class VendorPolicyRejectedError extends AppError {
  constructor(code: string, message: string) {
    super(code, 422, message);
  }
}
