import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

type LoginResponse = {
  token: string;
  user: {
    id: number;
    orgId: number;
    name: string;
    email: string;
    role: string;
  };
};

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:4001';
const EXPENSE_SERVICE_URL = process.env.EXPENSE_SERVICE_URL || 'http://localhost:4002';

const EMPLOYEE_EMAIL = process.env.EMPLOYEE_EMAIL || '';
const EMPLOYEE_PASSWORD = process.env.EMPLOYEE_PASSWORD || '';
const MANAGER_EMAIL = process.env.MANAGER_EMAIL || '';
const MANAGER_PASSWORD = process.env.MANAGER_PASSWORD || '';
const ACCOUNTANT_EMAIL = process.env.ACCOUNTANT_EMAIL || '';
const ACCOUNTANT_PASSWORD = process.env.ACCOUNTANT_PASSWORD || '';

const ensureCredentials = () => {
  const required = [
    ['EMPLOYEE_EMAIL', EMPLOYEE_EMAIL],
    ['EMPLOYEE_PASSWORD', EMPLOYEE_PASSWORD],
    ['MANAGER_EMAIL', MANAGER_EMAIL],
    ['MANAGER_PASSWORD', MANAGER_PASSWORD],
    ['ACCOUNTANT_EMAIL', ACCOUNTANT_EMAIL],
    ['ACCOUNTANT_PASSWORD', ACCOUNTANT_PASSWORD],
  ];

  const missing = required.filter(([, value]) => !value).map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
};

const login = async (email: string, password: string): Promise<LoginResponse> => {
  const response = await axios.post<LoginResponse>(`${AUTH_SERVICE_URL}/api/auth/login`, {
    email,
    password,
  });

  return response.data;
};

const main = async () => {
  ensureCredentials();

  const employee = await login(EMPLOYEE_EMAIL, EMPLOYEE_PASSWORD);
  const manager = await login(MANAGER_EMAIL, MANAGER_PASSWORD);
  const accountant = await login(ACCOUNTANT_EMAIL, ACCOUNTANT_PASSWORD);

  const invoiceNo = `SMOKE-${Date.now()}`;

  const createdExpenseResponse = await axios.post(`${EXPENSE_SERVICE_URL}/api/expenses`, {
    userId: employee.user.id,
    orgId: employee.user.orgId,
    vendorName: 'Demo Vendor Private Limited',
    vendorGstin: '27ABCDE1234F1Z5',
    invoiceNo,
    invoiceDate: '2026-04-08',
    totalAmount: 1180,
    taxableAmount: 1000,
    category: 'software',
    description: 'Smoke test expense',
    expenseType: 'business',
    paymentMode: 'corporate_card',
    isRcm: false,
  });

  const expenseId = createdExpenseResponse.data.expense.id as number;

  await axios.post(`${EXPENSE_SERVICE_URL}/api/expenses/${expenseId}/submit`, {
    actorId: employee.user.id,
    comment: 'Submitted from smoke test',
  });

  const managerQueueResponse = await axios.get(`${EXPENSE_SERVICE_URL}/api/approvals/pending`, {
    params: { approverId: manager.user.id },
  });

  const managerApproval = managerQueueResponse.data.approvals.find(
    (approval: { expense_id: number }) => approval.expense_id === expenseId
  );

  if (!managerApproval) {
    throw new Error('Expense did not appear in manager approval queue');
  }

  await axios.post(`${EXPENSE_SERVICE_URL}/api/expenses/${expenseId}/approvals`, {
    actorId: manager.user.id,
    action: 'approve',
    comments: 'Manager approved from smoke test',
  });

  const accountantQueueResponse = await axios.get(`${EXPENSE_SERVICE_URL}/api/approvals/pending`, {
    params: { approverId: accountant.user.id },
  });

  const accountantApproval = accountantQueueResponse.data.approvals.find(
    (approval: { expense_id: number }) => approval.expense_id === expenseId
  );

  if (!accountantApproval) {
    throw new Error('Expense did not appear in accountant approval queue');
  }

  await axios.post(`${EXPENSE_SERVICE_URL}/api/expenses/${expenseId}/approvals`, {
    actorId: accountant.user.id,
    action: 'approve',
    comments: 'Accountant approved from smoke test',
  });

  const finalExpenseResponse = await axios.get(`${EXPENSE_SERVICE_URL}/api/expenses/${expenseId}`);
  const payload = finalExpenseResponse.data;

  if (payload.expense.status !== 'finance_approved') {
    throw new Error(`Expected finance_approved, received ${payload.expense.status}`);
  }

  console.log(
    JSON.stringify(
      {
        smokeTest: 'approval-flow',
        expenseId,
        invoiceNo,
        finalStatus: payload.expense.status,
        approvalSteps: payload.approvalSteps,
        approvalActions: payload.approvalActions,
      },
      null,
      2
    )
  );
};

void main().catch((error: unknown) => {
  if (axios.isAxiosError(error)) {
    console.error(error.response?.data || error.message);
  } else if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error('Unknown smoke test failure');
  }

  process.exit(1);
});
