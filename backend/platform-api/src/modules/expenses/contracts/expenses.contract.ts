export type ExpenseStatus =
  | 'draft'
  | 'submitted'
  | 'manager_approved'
  | 'finance_approved'
  | 'rejected'
  | 'needs_correction';

export interface ExpenseSummary {
  id: string;
  tenantId: string;
  userId: string;
  vendorName: string | null;
  vendorGstin: string | null;
  invoiceNo: string | null;
  invoiceDate: string | null;
  totalAmount: string;
  taxableAmount: string;
  currency: string;
  status: ExpenseStatus;
  category: string | null;
  description: string | null;
  expenseType: string;
  paymentMode: string | null;
  itcStatus: string;
  isRcm: boolean;
  submittedAt: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateExpenseCommand {
  vendorName?: string | null;
  vendorGstin?: string | null;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  totalAmount: number;
  taxableAmount: number;
  currency?: string;
  category?: string | null;
  description?: string | null;
  expenseType?: string;
  paymentMode?: string | null;
  isRcm?: boolean;
}

export interface UpdateExpenseCommand {
  id: string;
  version: number;
  vendorName?: string | null;
  vendorGstin?: string | null;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  totalAmount?: number;
  taxableAmount?: number;
  category?: string | null;
  description?: string | null;
  paymentMode?: string | null;
}

export interface SubmitExpenseCommand {
  id: string;
  version: number;
  comment?: string | null;
}
