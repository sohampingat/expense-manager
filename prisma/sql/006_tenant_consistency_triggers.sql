DROP TRIGGER IF EXISTS trg_user_roles_user_id_same_tenant ON user_roles;
CREATE TRIGGER trg_user_roles_user_id_same_tenant
BEFORE INSERT OR UPDATE ON user_roles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('users', 'id', 'user_id');

DROP TRIGGER IF EXISTS trg_user_roles_role_id_tenant_shape ON user_roles;
CREATE TRIGGER trg_user_roles_role_id_tenant_shape
BEFORE INSERT OR UPDATE ON user_roles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_role_tenant_shape();

DROP TRIGGER IF EXISTS trg_delegations_delegator_same_tenant ON delegations;
CREATE TRIGGER trg_delegations_delegator_same_tenant
BEFORE INSERT OR UPDATE ON delegations
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('users', 'id', 'delegator_user_id');

DROP TRIGGER IF EXISTS trg_delegations_delegate_same_tenant ON delegations;
CREATE TRIGGER trg_delegations_delegate_same_tenant
BEFORE INSERT OR UPDATE ON delegations
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('users', 'id', 'delegate_user_id');

DROP TRIGGER IF EXISTS trg_user_sessions_user_same_tenant ON user_sessions;
CREATE TRIGGER trg_user_sessions_user_same_tenant
BEFORE INSERT OR UPDATE ON user_sessions
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('users', 'id', 'user_id');

DROP TRIGGER IF EXISTS trg_employee_profiles_user_same_tenant ON employee_profiles;
CREATE TRIGGER trg_employee_profiles_user_same_tenant
BEFORE INSERT OR UPDATE ON employee_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('users', 'id', 'user_id');

DROP TRIGGER IF EXISTS trg_employee_profiles_department_same_tenant ON employee_profiles;
CREATE TRIGGER trg_employee_profiles_department_same_tenant
BEFORE INSERT OR UPDATE ON employee_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('departments', 'id', 'department_id');

DROP TRIGGER IF EXISTS trg_employee_profiles_cost_center_same_tenant ON employee_profiles;
CREATE TRIGGER trg_employee_profiles_cost_center_same_tenant
BEFORE INSERT OR UPDATE ON employee_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('cost_centers', 'id', 'cost_center_id');

DROP TRIGGER IF EXISTS trg_employee_profiles_business_unit_same_tenant ON employee_profiles;
CREATE TRIGGER trg_employee_profiles_business_unit_same_tenant
BEFORE INSERT OR UPDATE ON employee_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('business_units', 'id', 'business_unit_id');

DROP TRIGGER IF EXISTS trg_reporting_managers_employee_same_tenant ON reporting_managers;
CREATE TRIGGER trg_reporting_managers_employee_same_tenant
BEFORE INSERT OR UPDATE ON reporting_managers
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('users', 'id', 'employee_user_id');

DROP TRIGGER IF EXISTS trg_reporting_managers_manager_same_tenant ON reporting_managers;
CREATE TRIGGER trg_reporting_managers_manager_same_tenant
BEFORE INSERT OR UPDATE ON reporting_managers
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('users', 'id', 'manager_user_id');

DROP TRIGGER IF EXISTS trg_org_mappings_department_same_tenant ON org_mappings;
CREATE TRIGGER trg_org_mappings_department_same_tenant
BEFORE INSERT OR UPDATE ON org_mappings
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('departments', 'id', 'department_id');

DROP TRIGGER IF EXISTS trg_org_mappings_cost_center_same_tenant ON org_mappings;
CREATE TRIGGER trg_org_mappings_cost_center_same_tenant
BEFORE INSERT OR UPDATE ON org_mappings
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('cost_centers', 'id', 'cost_center_id');

DROP TRIGGER IF EXISTS trg_org_mappings_business_unit_same_tenant ON org_mappings;
CREATE TRIGGER trg_org_mappings_business_unit_same_tenant
BEFORE INSERT OR UPDATE ON org_mappings
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('business_units', 'id', 'business_unit_id');

DROP TRIGGER IF EXISTS trg_vendor_tax_profiles_vendor_same_tenant ON vendor_tax_profiles;
CREATE TRIGGER trg_vendor_tax_profiles_vendor_same_tenant
BEFORE INSERT OR UPDATE ON vendor_tax_profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('vendors', 'id', 'vendor_id');

DROP TRIGGER IF EXISTS trg_vendor_status_history_vendor_same_tenant ON vendor_status_history;
CREATE TRIGGER trg_vendor_status_history_vendor_same_tenant
BEFORE INSERT OR UPDATE ON vendor_status_history
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_same_tenant('vendors', 'id', 'vendor_id');
