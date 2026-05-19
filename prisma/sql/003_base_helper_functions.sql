CREATE SCHEMA IF NOT EXISTS app_private;

CREATE OR REPLACE FUNCTION app_private.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_private.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_private.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false')::boolean
$$;

CREATE OR REPLACE FUNCTION app_private.forbid_update_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'append-only table "%" does not allow %', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$;

CREATE OR REPLACE FUNCTION app_private.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app_private.enforce_version_increment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION
      'optimistic concurrency violation on %: version must advance from % to %',
      TG_TABLE_NAME, OLD.version, OLD.version + 1
      USING ERRCODE = '40001';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app_private.enforce_same_tenant()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_parent_table text := TG_ARGV[0];
  v_parent_id_col text := TG_ARGV[1];
  v_child_fk_col text := TG_ARGV[2];
  v_parent_tenant_id uuid;
  v_child_fk_value uuid;
  v_sql text;
BEGIN
  v_sql := format('SELECT ($1).%I::uuid', v_child_fk_col);
  EXECUTE v_sql INTO v_child_fk_value USING NEW;

  IF v_child_fk_value IS NULL THEN
    RETURN NEW;
  END IF;

  v_sql := format(
    'SELECT tenant_id FROM %I WHERE %I = $1',
    v_parent_table,
    v_parent_id_col
  );
  EXECUTE v_sql INTO v_parent_tenant_id USING v_child_fk_value;

  IF v_parent_tenant_id IS NULL THEN
    RAISE EXCEPTION
      'tenant consistency failure on %.%: missing parent row in table %',
      TG_TABLE_NAME, v_child_fk_col, v_parent_table
      USING ERRCODE = '23503';
  END IF;

  IF NEW.tenant_id <> v_parent_tenant_id THEN
    RAISE EXCEPTION
      'tenant mismatch on %.%: child tenant % does not match parent tenant %',
      TG_TABLE_NAME, v_child_fk_col, NEW.tenant_id, v_parent_tenant_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app_private.enforce_role_tenant_shape()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_role_tenant_id uuid;
  v_is_system boolean;
BEGIN
  SELECT tenant_id, is_system
  INTO v_role_tenant_id, v_is_system
  FROM roles
  WHERE id = NEW.role_id;

  IF v_is_system IS NULL THEN
    RAISE EXCEPTION 'role % not found', NEW.role_id USING ERRCODE = '23503';
  END IF;

  IF v_is_system THEN
    RETURN NEW;
  END IF;

  IF v_role_tenant_id <> NEW.tenant_id THEN
    RAISE EXCEPTION
      'tenant mismatch on user_roles.role_id: child tenant % does not match role tenant %',
      NEW.tenant_id, v_role_tenant_id
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app_private.apply_standard_tenant_rls(p_table regclass)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', p_table);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', p_table);

  EXECUTE format('DROP POLICY IF EXISTS tenant_select ON %s', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_insert ON %s', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_update ON %s', p_table);

  EXECUTE format(
    'CREATE POLICY tenant_select ON %s FOR SELECT USING (tenant_id = app_private.current_tenant_id() OR app_private.is_platform_admin())',
    p_table
  );
  EXECUTE format(
    'CREATE POLICY tenant_insert ON %s FOR INSERT WITH CHECK (tenant_id = app_private.current_tenant_id() OR app_private.is_platform_admin())',
    p_table
  );
  EXECUTE format(
    'CREATE POLICY tenant_update ON %s FOR UPDATE USING (tenant_id = app_private.current_tenant_id() OR app_private.is_platform_admin()) WITH CHECK (tenant_id = app_private.current_tenant_id() OR app_private.is_platform_admin())',
    p_table
  );
END;
$$;

CREATE OR REPLACE FUNCTION app_private.apply_append_only_tenant_rls(p_table regclass)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', p_table);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', p_table);

  EXECUTE format('DROP POLICY IF EXISTS tenant_select ON %s', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_insert ON %s', p_table);

  EXECUTE format(
    'CREATE POLICY tenant_select ON %s FOR SELECT USING (tenant_id = app_private.current_tenant_id() OR app_private.is_platform_admin())',
    p_table
  );
  EXECUTE format(
    'CREATE POLICY tenant_insert ON %s FOR INSERT WITH CHECK (tenant_id = app_private.current_tenant_id() OR app_private.is_platform_admin())',
    p_table
  );
END;
$$;

CREATE OR REPLACE FUNCTION app_private.apply_roles_rls(p_table regclass)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', p_table);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', p_table);

  EXECUTE format('DROP POLICY IF EXISTS tenant_select ON %s', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_insert ON %s', p_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_update ON %s', p_table);

  EXECUTE format(
    'CREATE POLICY tenant_select ON %s FOR SELECT USING (tenant_id = app_private.current_tenant_id() OR tenant_id IS NULL OR app_private.is_platform_admin())',
    p_table
  );
  EXECUTE format(
    'CREATE POLICY tenant_insert ON %s FOR INSERT WITH CHECK ((tenant_id = app_private.current_tenant_id()) OR (tenant_id IS NULL AND app_private.is_platform_admin()))',
    p_table
  );
  EXECUTE format(
    'CREATE POLICY tenant_update ON %s FOR UPDATE USING (tenant_id = app_private.current_tenant_id() OR tenant_id IS NULL OR app_private.is_platform_admin()) WITH CHECK ((tenant_id = app_private.current_tenant_id()) OR (tenant_id IS NULL AND app_private.is_platform_admin()))',
    p_table
  );
END;
$$;
