import { AppError } from '../../../shared/errors/app-error.js';

export class ExpenseNotFoundError extends AppError {
  constructor() {
    super('EXPENSE_NOT_FOUND', 404, 'Expense not found');
  }
}

export class ExpenseStatusTransitionError extends AppError {
  constructor(fromStatus: string, toStatus: string) {
    super(
      'INVALID_STATUS_TRANSITION',
      409,
      `Cannot transition expense from '${fromStatus}' to '${toStatus}'`
    );
  }
}

export class DuplicateInvoiceError extends AppError {
  constructor() {
    super('DUPLICATE_INVOICE', 409, 'A duplicate invoice already exists for this vendor/invoice number/date');
  }
}

export class StaleExpenseVersionError extends AppError {
  constructor() {
    super('STALE_VERSION', 409, 'Expense was modified by another request. Please reload and retry.');
  }
}

export class ManagerNotFoundError extends AppError {
  constructor() {
    super('MANAGER_NOT_FOUND', 400, 'No manager configured for this organization');
  }
}

export class FinanceApproverNotFoundError extends AppError {
  constructor() {
    super('FINANCE_APPROVER_NOT_FOUND', 400, 'No finance approver configured for this organization');
  }
}

export class SelfApprovalError extends AppError {
  constructor() {
    super('SELF_APPROVAL_FORBIDDEN', 403, 'You cannot approve your own expense');
  }
}

export class NoPendingApprovalStepError extends AppError {
  constructor() {
    super('NO_PENDING_APPROVAL', 404, 'No pending approval step found for this actor');
  }
}

export class PriorPendingStepError extends AppError {
  constructor() {
    super('PREVIOUS_STEP_PENDING', 409, 'A previous approval step is still pending');
  }
}
