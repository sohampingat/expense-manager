import dotenv from 'dotenv';

dotenv.config();

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:4001';
const EXPENSE_SERVICE_URL = process.env.EXPENSE_SERVICE_URL || 'http://localhost:4002';

type UserSession = {
  token: string;
  user: {
    id: number;
    orgId: number;
    role: string;
    email: string;
    name: string;
  };
};

const jsonRequest = async <T>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> => {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  const body = (await response.json()) as T;
  return { status: response.status, body };
};

const assert = (condition: unknown, message: string) => {
  if (!condition) {
    throw new Error(message);
  }
};

const login = async (email: string, password: string) => {
  const response = await jsonRequest<UserSession>(`${AUTH_SERVICE_URL}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  assert(response.status === 200, `Login failed for ${email}`);
  return response.body;
};

const createUser = async (orgId: number, name: string, email: string, password: string, role: string) => {
  const response = await jsonRequest<{ user: { id: number; role: string } }>(`${AUTH_SERVICE_URL}/api/auth/users`, {
    method: 'POST',
    body: JSON.stringify({ orgId, name, email, password, role }),
  });

  assert(response.status === 201, `Failed to create ${role}`);
  return response.body.user;
};

const createExpense = async (userId: number, orgId: number, invoiceNo: string, vendorGstin: string) => {
  const response = await jsonRequest<{ expense: { id: number; status: string } }>(`${EXPENSE_SERVICE_URL}/api/expenses`, {
    method: 'POST',
    body: JSON.stringify({
      userId,
      orgId,
      vendorName: 'Verification Vendor LLP',
      vendorGstin,
      invoiceNo,
      invoiceDate: '2026-04-08',
      totalAmount: 1180,
      taxableAmount: 1000,
      category: 'software',
      description: 'Verification flow expense',
      expenseType: 'business',
      paymentMode: 'corporate_card',
      isRcm: false,
    }),
  });

  assert(response.status === 201, 'Expense creation failed');
  return response.body.expense;
};

const uploadInvoice = async (expenseId: number, orgId: number, actorId: number) => {
  const formData = new FormData();
  const blob = new Blob(['sample invoice payload'], { type: 'text/plain' });
  formData.append('invoice', blob, 'invoice-verify-1001.txt');
  formData.append('expenseId', String(expenseId));
  formData.append('orgId', String(orgId));
  formData.append('actorId', String(actorId));

  const response = await fetch(`${EXPENSE_SERVICE_URL}/api/invoices/upload`, {
    method: 'POST',
    body: formData,
  });

  const body = await response.json();
  assert(response.status === 201, 'Invoice upload failed');
  return body;
};

const submitExpense = async (expenseId: number, actorId: number) =>
  jsonRequest<{ nextStatus?: string; error?: string }>(`${EXPENSE_SERVICE_URL}/api/expenses/${expenseId}/submit`, {
    method: 'POST',
    body: JSON.stringify({ actorId, comment: 'Submitted from verification suite' }),
  });

const approveExpense = async (expenseId: number, actorId: number, action: 'approve' | 'reject') =>
  jsonRequest<{ expenseStatus?: string; error?: string }>(`${EXPENSE_SERVICE_URL}/api/expenses/${expenseId}/approvals`, {
    method: 'POST',
    body: JSON.stringify({ actorId, action, comments: `Verification ${action}` }),
  });

const getExpense = async (expenseId: number) =>
  jsonRequest<{
    expense: { status: string };
    invoices: Array<{ id: number }>;
    approvalSteps: Array<{ status: string }>;
    approvalActions: Array<{ action: string }>;
  }>(`${EXPENSE_SERVICE_URL}/api/expenses/${expenseId}`);

const run = async () => {
  const stamp = Date.now();
  const adminEmail = `admin.${stamp}@example.com`;
  const managerEmail = `manager.${stamp}@example.com`;
  const accountantEmail = `accountant.${stamp}@example.com`;
  const employeeEmail = `employee.${stamp}@example.com`;
  const password = 'Password123';

  const registration = await jsonRequest<{ user: { id: number; org_id: number } }>(`${AUTH_SERVICE_URL}/api/auth/register`, {
    method: 'POST',
    body: JSON.stringify({
      name: 'Verification Admin',
      email: adminEmail,
      password,
      orgName: `Verification Org ${stamp}`,
      gstin: '27ABCDE1234F1Z5',
      stateCode: '27',
    }),
  });

  assert(registration.status === 201, 'Admin registration failed');

  const admin = await login(adminEmail, password);
  await createUser(admin.user.orgId, 'Verification Manager', managerEmail, password, 'manager');
  await createUser(admin.user.orgId, 'Verification Accountant', accountantEmail, password, 'accountant');
  const employee = await createUser(admin.user.orgId, 'Verification Employee', employeeEmail, password, 'employee');

  const goodExpense = await createExpense(employee.id, admin.user.orgId, `INV-${stamp}`, '27ABCDE1234F1Z5');
  await uploadInvoice(goodExpense.id, admin.user.orgId, employee.id);

  const functionalSubmit = await submitExpense(goodExpense.id, employee.id);
  assert(functionalSubmit.status === 200, 'Functional submit failed');

  const adminApprovalOne = await approveExpense(goodExpense.id, admin.user.id, 'approve');
  assert(adminApprovalOne.status === 200, 'Admin manager-stage override failed');

  const adminApprovalTwo = await approveExpense(goodExpense.id, admin.user.id, 'approve');
  assert(adminApprovalTwo.status === 200, 'Admin finance-stage override failed');

  const finalExpense = await getExpense(goodExpense.id);
  assert(finalExpense.status === 200, 'Fetching final expense failed');
  assert(finalExpense.body.expense.status === 'finance_approved', 'Expense did not reach finance_approved');
  assert(finalExpense.body.invoices.length > 0, 'Invoice metadata missing');

  const badGstinExpense = await createExpense(employee.id, admin.user.orgId, `BADGST-${stamp}`, 'INVALIDGSTIN123');
  const badGstinSubmit = await submitExpense(badGstinExpense.id, employee.id);
  assert(badGstinSubmit.status === 400, 'Invalid GSTIN negative test should fail');

  const duplicateSource = await createExpense(employee.id, admin.user.orgId, `DUP-${stamp}`, '27ABCDE1234F1Z5');
  const duplicatePeer = await createExpense(employee.id, admin.user.orgId, `DUP-${stamp}`, '27ABCDE1234F1Z5');
  const duplicateFirstSubmit = await submitExpense(duplicateSource.id, employee.id);
  assert(duplicateFirstSubmit.status === 200, 'First duplicate candidate should submit');
  const duplicateSecondSubmit = await submitExpense(duplicatePeer.id, employee.id);
  assert(duplicateSecondSubmit.status === 409, 'Duplicate invoice negative test should fail');

  console.log(
    JSON.stringify(
      {
        functional: {
          expenseId: goodExpense.id,
          finalStatus: finalExpense.body.expense.status,
          invoiceCount: finalExpense.body.invoices.length,
        },
        negative: {
          invalidGstinStatus: badGstinSubmit.status,
          duplicateStatus: duplicateSecondSubmit.status,
        },
        regression: {
          adminOverrideApprovals: [adminApprovalOne.status, adminApprovalTwo.status],
          approvalActionCount: finalExpense.body.approvalActions.length,
        },
      },
      null,
      2
    )
  );
};

void run().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
