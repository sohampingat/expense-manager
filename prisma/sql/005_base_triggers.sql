DROP TRIGGER IF EXISTS trg_tenant_settings_touch_updated_at ON tenant_settings;
CREATE TRIGGER trg_tenant_settings_touch_updated_at
BEFORE UPDATE ON tenant_settings
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_tenant_features_touch_updated_at ON tenant_features;
CREATE TRIGGER trg_tenant_features_touch_updated_at
BEFORE UPDATE ON tenant_features
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_tenant_domains_touch_updated_at ON tenant_domains;
CREATE TRIGGER trg_tenant_domains_touch_updated_at
BEFORE UPDATE ON tenant_domains
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_tenant_key_metadata_touch_updated_at ON tenant_key_metadata;
CREATE TRIGGER trg_tenant_key_metadata_touch_updated_at
BEFORE UPDATE ON tenant_key_metadata
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_users_touch_updated_at ON users;
CREATE TRIGGER trg_users_touch_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_user_roles_touch_updated_at ON user_roles;
CREATE TRIGGER trg_user_roles_touch_updated_at
BEFORE UPDATE ON user_roles
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_delegations_touch_updated_at ON delegations;
CREATE TRIGGER trg_delegations_touch_updated_at
BEFORE UPDATE ON delegations
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_user_sessions_touch_updated_at ON user_sessions;
CREATE TRIGGER trg_user_sessions_touch_updated_at
BEFORE UPDATE ON user_sessions
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_identity_providers_touch_updated_at ON identity_providers;
CREATE TRIGGER trg_identity_providers_touch_updated_at
BEFORE UPDATE ON identity_providers
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_departments_touch_updated_at ON departments;
CREATE TRIGGER trg_departments_touch_updated_at
BEFORE UPDATE ON departments
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_cost_centers_touch_updated_at ON cost_centers;
CREATE TRIGGER trg_cost_centers_touch_updated_at
BEFORE UPDATE ON cost_centers
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_business_units_touch_updated_at ON business_units;
CREATE TRIGGER trg_business_units_touch_updated_at
BEFORE UPDATE ON business_units
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_employee_profiles_touch_updated_at ON employee_profiles;
CREATE TRIGGER trg_employee_profiles_touch_updated_at
BEFORE UPDATE ON employee_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_reporting_managers_touch_updated_at ON reporting_managers;
CREATE TRIGGER trg_reporting_managers_touch_updated_at
BEFORE UPDATE ON reporting_managers
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_org_mappings_touch_updated_at ON org_mappings;
CREATE TRIGGER trg_org_mappings_touch_updated_at
BEFORE UPDATE ON org_mappings
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_vendors_touch_updated_at ON vendors;
CREATE TRIGGER trg_vendors_touch_updated_at
BEFORE UPDATE ON vendors
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_vendor_tax_profiles_touch_updated_at ON vendor_tax_profiles;
CREATE TRIGGER trg_vendor_tax_profiles_touch_updated_at
BEFORE UPDATE ON vendor_tax_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_outbox_messages_touch_updated_at ON outbox_messages;
CREATE TRIGGER trg_outbox_messages_touch_updated_at
BEFORE UPDATE ON outbox_messages
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_idempotency_keys_touch_updated_at ON idempotency_keys;
CREATE TRIGGER trg_idempotency_keys_touch_updated_at
BEFORE UPDATE ON idempotency_keys
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_users_enforce_version_increment ON users;
CREATE TRIGGER trg_users_enforce_version_increment
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_user_roles_enforce_version_increment ON user_roles;
CREATE TRIGGER trg_user_roles_enforce_version_increment
BEFORE UPDATE ON user_roles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_delegations_enforce_version_increment ON delegations;
CREATE TRIGGER trg_delegations_enforce_version_increment
BEFORE UPDATE ON delegations
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_employee_profiles_enforce_version_increment ON employee_profiles;
CREATE TRIGGER trg_employee_profiles_enforce_version_increment
BEFORE UPDATE ON employee_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_outbox_messages_enforce_version_increment ON outbox_messages;
CREATE TRIGGER trg_outbox_messages_enforce_version_increment
BEFORE UPDATE ON outbox_messages
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_vendors_enforce_version_increment ON vendors;
CREATE TRIGGER trg_vendors_enforce_version_increment
BEFORE UPDATE ON vendors
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_vendor_tax_profiles_enforce_version_increment ON vendor_tax_profiles;
CREATE TRIGGER trg_vendor_tax_profiles_enforce_version_increment
BEFORE UPDATE ON vendor_tax_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_idempotency_keys_enforce_version_increment ON idempotency_keys;
CREATE TRIGGER trg_idempotency_keys_enforce_version_increment
BEFORE UPDATE ON idempotency_keys
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();
