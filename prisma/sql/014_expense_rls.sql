SELECT app_private.apply_standard_tenant_rls('expenses');
SELECT app_private.apply_standard_tenant_rls('expense_lines');
SELECT app_private.apply_standard_tenant_rls('invoices');
SELECT app_private.apply_standard_tenant_rls('invoice_extractions');
SELECT app_private.apply_standard_tenant_rls('gst_ledger_entries');
SELECT app_private.apply_standard_tenant_rls('approval_steps');
SELECT app_private.apply_append_only_tenant_rls('approval_actions');
