DO $$
DECLARE
  target_table text;
  tables text[] := ARRAY[
    'tenant_settings',
    'tenant_features',
    'tenant_domains',
    'tenant_key_metadata',
    'users',
    'roles',
    'user_roles',
    'delegations',
    'user_sessions',
    'identity_providers',
    'departments',
    'cost_centers',
    'business_units',
    'employee_profiles',
    'reporting_managers',
    'org_mappings',
    'vendors',
    'vendor_tax_profiles',
    'vendor_status_history',
    'business_events',
    'audit_evidence',
    'outbox_messages',
    'inbox_messages',
    'idempotency_keys'
  ];
  has_rls boolean;
  has_force_rls boolean;
BEGIN
  FOREACH target_table IN ARRAY tables LOOP
    SELECT c.relrowsecurity, c.relforcerowsecurity
    INTO has_rls, has_force_rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = target_table
      AND n.nspname = 'public';

    IF has_rls IS DISTINCT FROM true OR has_force_rls IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'RLS hardening failed for table %', target_table;
    END IF;
  END LOOP;
END
$$;
