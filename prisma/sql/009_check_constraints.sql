ALTER TABLE tenants
  ADD CONSTRAINT chk_tenants_status_valid
  CHECK (status IN ('active', 'suspended', 'closed'));

ALTER TABLE tenant_domains
  ADD CONSTRAINT chk_tenant_domains_nonempty
  CHECK (length(trim(domain::text)) > 0);

ALTER TABLE users
  ADD CONSTRAINT chk_users_status_valid
  CHECK (status IN ('invited', 'active', 'suspended', 'disabled'));

ALTER TABLE roles
  ADD CONSTRAINT chk_roles_scope_valid
  CHECK (scope IN ('system', 'tenant'));

ALTER TABLE roles
  ADD CONSTRAINT chk_roles_system_shape
  CHECK (
    (is_system = true AND tenant_id IS NULL AND scope = 'system')
    OR
    (is_system = false AND tenant_id IS NOT NULL AND scope = 'tenant')
  );

ALTER TABLE delegations
  ADD CONSTRAINT chk_delegations_date_valid
  CHECK (ends_at > starts_at);

ALTER TABLE delegations
  ADD CONSTRAINT chk_delegations_not_self
  CHECK (delegator_user_id <> delegate_user_id);

ALTER TABLE delegations
  ADD CONSTRAINT chk_delegations_status_valid
  CHECK (status IN ('draft', 'active', 'expired', 'revoked'));

ALTER TABLE user_sessions
  ADD CONSTRAINT chk_user_sessions_expiry_valid
  CHECK (expires_at > created_at);

ALTER TABLE identity_providers
  ADD CONSTRAINT chk_identity_providers_status_valid
  CHECK (status IN ('active', 'inactive', 'disabled'));

ALTER TABLE departments
  ADD CONSTRAINT chk_departments_status_valid
  CHECK (status IN ('active', 'inactive'));

ALTER TABLE cost_centers
  ADD CONSTRAINT chk_cost_centers_status_valid
  CHECK (status IN ('active', 'inactive'));

ALTER TABLE business_units
  ADD CONSTRAINT chk_business_units_status_valid
  CHECK (status IN ('active', 'inactive'));

ALTER TABLE employee_profiles
  ADD CONSTRAINT chk_employee_profiles_status_valid
  CHECK (employment_status IN ('active', 'inactive', 'on_leave', 'terminated'));

ALTER TABLE reporting_managers
  ADD CONSTRAINT chk_reporting_managers_dates_valid
  CHECK (effective_to IS NULL OR effective_to >= effective_from);

ALTER TABLE vendors
  ADD CONSTRAINT chk_vendors_status_valid
  CHECK (status IN ('active', 'inactive', 'suspended'));

ALTER TABLE vendors
  ADD CONSTRAINT chk_vendors_country_code_shape
  CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$');

ALTER TABLE vendor_tax_profiles
  ADD CONSTRAINT chk_vendor_tax_profiles_dates_valid
  CHECK (effective_to IS NULL OR effective_to >= effective_from);

ALTER TABLE vendor_tax_profiles
  ADD CONSTRAINT chk_vendor_tax_profiles_registration_type_valid
  CHECK (
    registration_type IS NULL
    OR registration_type IN ('regular', 'composition', 'unregistered', 'sez', 'overseas')
  );

ALTER TABLE outbox_messages
  ADD CONSTRAINT chk_outbox_attempt_count_nonnegative
  CHECK (attempt_count >= 0);

ALTER TABLE idempotency_keys
  ADD CONSTRAINT chk_idempotency_keys_status_valid
  CHECK (status IN ('in_progress', 'completed', 'failed'));
