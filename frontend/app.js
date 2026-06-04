const state = {
  session: null,
  token: null,
  users: [],
  expenses: [],
  selectedExpenseId: null,
};

const els = {
  toast: document.getElementById('toast'),
  sessionRole: document.getElementById('session-role'),
  sessionCopy: document.getElementById('session-copy'),
  healthAuth: document.getElementById('health-auth'),
  healthExpense: document.getElementById('health-expense'),
  healthGst: document.getElementById('health-gst'),
  usersList: document.getElementById('users-list'),
  expensesList: document.getElementById('expenses-list'),
  approvalsList: document.getElementById('approvals-list'),
  expenseDetail: document.getElementById('expense-detail'),
  gstOutput: document.getElementById('gst-output'),
};

const api = async (path, options = {}) => {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  // Attach JWT if we have one
  if (state.token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  const response = await fetch(path, {
    headers,
    ...options,
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw new Error(payload.error || payload.message || 'Request failed');
  }

  return payload;
};

const formToObject = (form) => Object.fromEntries(new FormData(form).entries());

const showToast = (message, kind = 'success') => {
  els.toast.hidden = false;
  els.toast.className = `toast ${kind}`;
  els.toast.textContent = message;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    els.toast.hidden = true;
  }, 3200);
};

const setHealth = (element, ok, label) => {
  element.textContent = label;
  element.className = ok ? 'status-chip status-ok' : 'status-chip status-error';
};

const switchView = (view) => {
  document.querySelectorAll('.nav-pill').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });

  document.querySelectorAll('.view').forEach((panel) => {
    panel.classList.toggle('active', panel.dataset.viewPanel === view);
  });
};

const renderSession = () => {
  if (!state.session) {
    els.sessionRole.textContent = 'No active session';
    els.sessionCopy.textContent = 'Register an organization admin or log in with a seeded user.';
    return;
  }

  const { user } = state.session;
  els.sessionRole.textContent = `${user.name} • ${user.role}`;
  els.sessionCopy.textContent = `Org ${user.orgId} · ${user.email}`;
};

const renderUsers = () => {
  if (state.users.length === 0) {
    els.usersList.className = 'list-stack empty-state';
    els.usersList.textContent = 'No users found for this organization yet.';
    return;
  }

  els.usersList.className = 'list-stack';
  els.usersList.innerHTML = state.users
    .map(
      (user) => `
        <article class="list-card">
          <header>
            <div>
              <h4>${user.name}</h4>
              <p class="list-meta">${user.email}</p>
            </div>
            <span class="status-chip status-${user.role}">${user.role}</span>
          </header>
        </article>
      `
    )
    .join('');
};

const renderExpenses = () => {
  if (state.expenses.length === 0) {
    els.expensesList.className = 'list-stack empty-state';
    els.expensesList.textContent = 'No expenses yet. Create one as an employee or admin.';
    return;
  }

  els.expensesList.className = 'list-stack';
  els.expensesList.innerHTML = state.expenses
    .map(
      (expense) => `
        <article class="list-card">
          <header>
            <div>
              <h4>${expense.vendor_name || 'Unnamed vendor'}</h4>
              <p class="list-meta">${expense.invoice_no || 'No invoice'} · Rs ${expense.total_amount}</p>
            </div>
            <span class="status-chip status-${expense.status}">${expense.status.replace('_', ' ')}</span>
          </header>
          <p class="list-meta">${expense.category || 'uncategorized'} · ${expense.invoice_date || 'no invoice date'}</p>
          <div class="list-actions">
            <button class="button-secondary" data-expense-detail="${expense.id}">View detail</button>
            ${
              state.session &&
              state.session.user.id === expense.user_id &&
              ['draft', 'needs_correction'].includes(expense.status)
                ? `<button class="button-primary" data-expense-submit="${expense.id}">Submit</button>`
                : ''
            }
          </div>
        </article>
      `
    )
    .join('');
};

const renderApprovals = async () => {
  if (!state.session || !['manager', 'accountant', 'admin'].includes(state.session.user.role)) {
    els.approvalsList.className = 'list-stack empty-state';
    els.approvalsList.textContent = 'Log in as a manager or accountant to review pending work.';
    return;
  }

  try {
    const payload = await api(`/api/approvals/pending?approverId=${state.session.user.id}`);
    const approvals = payload.approvals || [];

    if (approvals.length === 0) {
      els.approvalsList.className = 'list-stack empty-state';
      els.approvalsList.textContent = 'No pending approvals for this user.';
      return;
    }

    els.approvalsList.className = 'list-stack';
    els.approvalsList.innerHTML = approvals
      .map(
        (approval) => `
          <article class="list-card">
            <header>
              <div>
                <h4>${approval.vendor_name || 'Unnamed vendor'}</h4>
                <p class="list-meta">Expense #${approval.expense_id} · ${approval.invoice_no || 'No invoice number'}</p>
              </div>
              <span class="status-chip status-${approval.status}">${approval.approver_role}</span>
            </header>
            <p class="list-meta">${approval.category || 'uncategorized'} · Rs ${approval.total_amount}</p>
            <div class="list-actions">
              <button class="button-secondary" data-expense-detail="${approval.expense_id}">Inspect</button>
              <button class="button-primary" data-approval-action="approve" data-expense-id="${approval.expense_id}">Approve</button>
              <button class="button-danger" data-approval-action="reject" data-expense-id="${approval.expense_id}">Reject</button>
            </div>
          </article>
        `
      )
      .join('');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const renderExpenseDetail = async (expenseId) => {
  try {
    const payload = await api(`/api/expenses/${expenseId}`);
    const { expense, approvalSteps, approvalActions, invoices = [] } = payload;

    state.selectedExpenseId = expenseId;
    els.expenseDetail.className = 'detail-card';
    els.expenseDetail.innerHTML = `
      <header>
        <h3>${expense.vendor_name || 'Unnamed vendor'}</h3>
        <span class="status-chip status-${expense.status}">${expense.status.replace('_', ' ')}</span>
      </header>

      <div class="detail-grid">
        <div class="detail-stat"><span>Invoice</span><strong>${expense.invoice_no || 'N/A'}</strong></div>
        <div class="detail-stat"><span>Vendor GSTIN</span><strong>${expense.vendor_gstin || 'N/A'}</strong></div>
        <div class="detail-stat"><span>Taxable amount</span><strong>Rs ${expense.taxable_amount}</strong></div>
        <div class="detail-stat"><span>Total amount</span><strong>Rs ${expense.total_amount}</strong></div>
      </div>

      <div class="timeline">
        <div class="timeline-item">
          <strong>Approval steps</strong>
          <p>${approvalSteps.map((step) => `#${step.step_order} ${step.approver_role} → ${step.status}`).join('<br />') || 'No approval steps yet.'}</p>
        </div>
        <div class="timeline-item">
          <strong>Approval actions</strong>
          <p>${approvalActions.map((action) => `${action.action} by user ${action.actor_id}`).join('<br />') || 'No approval actions yet.'}</p>
        </div>
        <div class="timeline-item">
          <strong>Invoices</strong>
          <p>${
            invoices.length > 0
              ? invoices
                  .map(
                    (invoice) =>
                      `${invoice.original_file_name} → ${invoice.ocr_status} · ${
                        invoice.extracted_invoice_no || 'no invoice number'
                      } · confidence ${invoice.confidence_score || 'n/a'} · <a href="/api/invoices/${invoice.id}/file" target="_blank" rel="noreferrer">open file</a>`
                  )
                  .join('<br />')
              : 'No invoices uploaded yet.'
          }</p>
        </div>
      </div>
    `;
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const refreshUsers = async () => {
  if (!state.session) {
    renderUsers();
    return;
  }

  const payload = await api(`/api/auth/users?orgId=${state.session.user.orgId}`);
  state.users = payload.users || [];
  renderUsers();
};

const refreshExpenses = async () => {
  const payload = await api('/api/expenses');
  state.expenses = payload.expenses || [];
  renderExpenses();
};

const refreshHealth = async () => {
  const checks = [
    ['/api/auth/health', els.healthAuth, 'auth'],
    ['/api/expenses/health', els.healthExpense, 'expense'],
    ['/api/gst/health', els.healthGst, 'gst'],
  ];

  await Promise.all(
    checks.map(async ([path, el, name]) => {
      try {
        const payload = await api(path);
        setHealth(el, true, payload.status || `${name} ok`);
      } catch (_error) {
        setHealth(el, false, `${name} down`);
      }
    })
  );
};

const refreshAll = async () => {
  renderSession();
  await refreshHealth();
  await refreshUsers().catch(() => {});
  await refreshExpenses().catch(() => {});
  await renderApprovals();
  if (state.selectedExpenseId) {
    await renderExpenseDetail(state.selectedExpenseId);
  }
};

document.querySelectorAll('.nav-pill').forEach((button) => {
  button.addEventListener('click', () => switchView(button.dataset.view));
});

document.getElementById('register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = formToObject(form);

  try {
    await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });

    showToast('Organization admin registered. You can log in now.');
    form.reset();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = formToObject(form);

  try {
    const result = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });

    state.token = result.token;
    state.session = result;

    showToast(`Logged in as ${state.session.user.role}.`);
    await refreshAll();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.querySelector('.quick-login').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-quick-login]');
  if (!button) return;

  if (!state.session) {
    showToast('Log in once so the app knows which organization to search.', 'error');
    return;
  }

  try {
    await refreshUsers();
    const role = button.dataset.quickLogin;
    const candidate = [...state.users].reverse().find((user) => user.role === role);

    if (!candidate) {
      throw new Error(`No ${role} user found in this organization`);
    }

    const password = prompt(`Enter password for ${candidate.email}`, 'Password123');
    if (!password) return;

    const result = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: candidate.email, password }),
    });

    state.token = result.token;
    state.session = result;

    showToast(`Switched to ${role} session.`);
    await refreshAll();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('user-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!state.session) {
    showToast('Log in as an admin first.', 'error');
    return;
  }

  const form = event.currentTarget;
  const data = formToObject(form);

  try {
    await api('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        orgId: state.session.user.orgId,
      }),
    });

    showToast(`User ${data.role} created.`);
    form.reset();
    await refreshUsers();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('expense-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!state.session) {
    showToast('Log in first.', 'error');
    return;
  }

  const form = event.currentTarget;
  const data = formToObject(form);

  try {
    const payload = await api('/api/expenses', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        userId: state.session.user.id,
        orgId: state.session.user.orgId,
        totalAmount: Number(data.totalAmount),
        taxableAmount: Number(data.taxableAmount),
        isRcm: form.querySelector('[name="isRcm"]').checked,
      }),
    });

    showToast(`Draft expense #${payload.expense.id} created.`);
    await refreshExpenses();
    await renderExpenseDetail(payload.expense.id);
    switchView('expenses');
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('refresh-users').addEventListener('click', () => refreshUsers().catch((error) => showToast(error.message, 'error')));
document.getElementById('refresh-expenses').addEventListener('click', () => refreshExpenses().catch((error) => showToast(error.message, 'error')));
document.getElementById('refresh-approvals').addEventListener('click', () => renderApprovals().catch((error) => showToast(error.message, 'error')));

els.expensesList.addEventListener('click', async (event) => {
  const detailButton = event.target.closest('[data-expense-detail]');
  if (detailButton) {
    await renderExpenseDetail(Number(detailButton.dataset.expenseDetail));
    switchView('approvals');
    return;
  }

  const submitButton = event.target.closest('[data-expense-submit]');
  if (submitButton) {
    if (!state.session) {
      showToast('Log in first.', 'error');
      return;
    }

    try {
      await api(`/api/expenses/${submitButton.dataset.expenseSubmit}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          actorId: state.session.user.id,
          comment: 'Submitted from the browser prototype',
        }),
      });

      showToast('Expense submitted for approval.');
      await refreshExpenses();
      await renderApprovals();
    } catch (error) {
      showToast(error.message, 'error');
    }
  }
});

els.approvalsList.addEventListener('click', async (event) => {
  const detailButton = event.target.closest('[data-expense-detail]');
  if (detailButton) {
    await renderExpenseDetail(Number(detailButton.dataset.expenseDetail));
    return;
  }

  const actionButton = event.target.closest('[data-approval-action]');
  if (!actionButton || !state.session) return;

  const action = actionButton.dataset.approvalAction;
  const expenseId = Number(actionButton.dataset.expenseId);
  const comments = action === 'approve' ? 'Approved from browser prototype' : 'Rejected from browser prototype';

  try {
    await api(`/api/expenses/${expenseId}/approvals`, {
      method: 'POST',
      body: JSON.stringify({
        actorId: state.session.user.id,
        action,
        comments,
      }),
    });

    showToast(`Expense ${action}d.`);
    await renderApprovals();
    await refreshExpenses();
    await renderExpenseDetail(expenseId);
  } catch (error) {
    showToast(error.message, 'error');
  }
});

document.getElementById('gst-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = formToObject(event.currentTarget);

  try {
    const validation = await api('/api/gst/validate/gstin', {
      method: 'POST',
      body: JSON.stringify({ gstin: data.vendorGstin }),
    });

    const supply = await api('/api/gst/determine-supply', {
      method: 'POST',
      body: JSON.stringify({
        companyStateCode: data.companyStateCode,
        vendorGstin: data.vendorGstin,
      }),
    });

    const calculation = await api('/api/gst/calculate', {
      method: 'POST',
      body: JSON.stringify({
        taxableAmount: Number(data.taxableAmount),
        gstRate: Number(data.gstRate),
        cessAmount: Number(data.cessAmount),
        supplyType: supply.supplyType,
      }),
    });

    els.gstOutput.textContent = JSON.stringify(
      {
        validation,
        supply,
        calculation,
      },
      null,
      2
    );
  } catch (error) {
    els.gstOutput.textContent = error.message;
    showToast(error.message, 'error');
  }
});

document.getElementById('invoice-upload-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!state.session) {
    showToast('Log in first.', 'error');
    return;
  }

  if (!state.selectedExpenseId) {
    showToast('Select an expense first.', 'error');
    return;
  }

  const form = event.currentTarget;
  const fileInput = form.querySelector('[name="invoice"]');
  if (!fileInput.files || fileInput.files.length === 0) {
    showToast('Choose an invoice file first.', 'error');
    return;
  }

  const body = new FormData();
  body.append('invoice', fileInput.files[0]);
  body.append('expenseId', String(state.selectedExpenseId));
  body.append('orgId', String(state.session.user.orgId));
  body.append('actorId', String(state.session.user.id));

  try {
    await api('/api/invoices/upload', {
      method: 'POST',
      body,
    });

    showToast('Invoice uploaded and prototype scan completed.');
    form.reset();
    await renderExpenseDetail(state.selectedExpenseId);
  } catch (error) {
    showToast(error.message, 'error');
  }
});

window.addEventListener('load', async () => {
  const dateField = document.querySelector('[name="invoiceDate"]');
  if (dateField) {
    dateField.value = new Date().toISOString().slice(0, 10);
  }

  await refreshAll();
});
