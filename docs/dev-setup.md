# Development Setup

## Fresh database

For a brand-new local database, the schema in `db/init.sql` is enough:

```bash
docker compose up -d postgres
```

## Existing database upgrade

If your Postgres volume already exists, apply the explicit migration:

```bash
docker compose up -d postgres
docker exec -i expense_manager_db psql -U expense_admin -d expense_manager < db/migrations/001_workflow_upgrade.sql
```

This migration is idempotent and is meant for upgrading the older schema to the approval-and-audit-ready schema.

## Bootstrap users for approvals

After registering an organization and its first admin, create manager/accountant/employee users with:

```bash
cd backend/auth-service
npm install
npm run build
ORG_ID=1 \
MANAGER_NAME="Finance Manager" \
MANAGER_EMAIL="manager@example.com" \
MANAGER_PASSWORD="Password123" \
ACCOUNTANT_NAME="Lead Accountant" \
ACCOUNTANT_EMAIL="accountant@example.com" \
ACCOUNTANT_PASSWORD="Password123" \
EMPLOYEE_NAME="Demo Employee" \
EMPLOYEE_EMAIL="employee@example.com" \
EMPLOYEE_PASSWORD="Password123" \
node dist/scripts/bootstrapOrgUsers.js
```

The script is idempotent by email and also inserts matching `organization_users` memberships.

## End-to-end smoke flow

1. Register the org admin through `auth-service`.
2. Run the bootstrap script to add manager, accountant, and employee users.
3. Log in as the employee and create a draft expense.
4. Submit the expense with `actorId` set to the employee user ID.
5. Fetch `/api/approvals/pending?approverId=<manager_id>`.
6. Approve as manager.
7. Fetch `/api/approvals/pending?approverId=<accountant_id>`.
8. Approve as accountant.

At that point, the expense should move to `finance_approved`, with rows in `approval_steps`, `approval_actions`, and `audit_log`.

## Automated smoke test

Once the services are running and the org users are bootstrapped:

```bash
cd backend/expense-service
npm install
EMPLOYEE_EMAIL="employee@example.com" \
EMPLOYEE_PASSWORD="Password123" \
MANAGER_EMAIL="manager@example.com" \
MANAGER_PASSWORD="Password123" \
ACCOUNTANT_EMAIL="accountant@example.com" \
ACCOUNTANT_PASSWORD="Password123" \
npm run smoke:approval
```

By default the script targets:
- `AUTH_SERVICE_URL=http://localhost:4001`
- `EXPENSE_SERVICE_URL=http://localhost:4002`

It logs in as employee, manager, and accountant, creates a unique expense, submits it, performs both approvals, and verifies that the final expense status is `finance_approved`.

## Web prototype

Bring the full prototype up with:

```bash
docker compose up --build
```

Then open:

```text
http://localhost:3000
```

Suggested click path:

1. Register the organization admin in the `Onboarding` view.
2. Log in as that admin.
3. Go to `Team` and create a manager, accountant, and employee.
4. Quick-switch or log in as the employee.
5. Go to `Expenses`, create a draft, then submit it.
6. Quick-switch to manager and approve it from `Approvals`.
7. Quick-switch to accountant and approve it from `Approvals`.
8. Inspect the final expense detail and GST lab output.

The frontend uses Nginx proxy routes, so the browser talks only to `localhost:3000` while Nginx forwards API calls to the right containers.

## Verification suite

To run functional, negative, and regression-oriented API verification against the running stack:

```bash
cd backend/expense-service
npm install
AUTH_SERVICE_URL="http://localhost:4001" \
EXPENSE_SERVICE_URL="http://localhost:4002" \
npm run verify:prototype
```

This suite covers:
- functional: org registration, team creation, expense creation, invoice upload, submission, and approval
- negative: invalid GSTIN submission and duplicate invoice detection
- regression: admin approval override across all pending approval steps
