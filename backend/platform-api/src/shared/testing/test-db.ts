import { prisma } from '../database/prisma.js';

export async function resetTestData() {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      vendor_status_history,
      vendor_tax_profiles,
      vendors,
      approval_actions,
      approval_steps,
      gst_ledger_entries,
      invoice_extractions,
      invoices,
      expense_lines,
      expenses,
      idempotency_keys,
      outbox_messages,
      audit_evidence,
      business_events,
      org_mappings,
      reporting_managers,
      employee_profiles,
      business_units,
      cost_centers,
      departments,
      identity_providers,
      user_sessions,
      delegations,
      user_roles,
      role_permissions,
      permissions,
      roles,
      users,
      tenant_key_metadata,
      tenant_domains,
      tenant_features,
      tenant_settings,
      tenants
    RESTART IDENTITY CASCADE
  `);
}
