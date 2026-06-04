-- Touch updated_at triggers
DROP TRIGGER IF EXISTS trg_expenses_touch_updated_at ON expenses;
CREATE TRIGGER trg_expenses_touch_updated_at
BEFORE UPDATE ON expenses
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_expense_lines_touch_updated_at ON expense_lines;
CREATE TRIGGER trg_expense_lines_touch_updated_at
BEFORE UPDATE ON expense_lines
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_invoices_touch_updated_at ON invoices;
CREATE TRIGGER trg_invoices_touch_updated_at
BEFORE UPDATE ON invoices
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_invoice_extractions_touch_updated_at ON invoice_extractions;
CREATE TRIGGER trg_invoice_extractions_touch_updated_at
BEFORE UPDATE ON invoice_extractions
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_approval_steps_touch_updated_at ON approval_steps;
CREATE TRIGGER trg_approval_steps_touch_updated_at
BEFORE UPDATE ON approval_steps
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

-- Enforce version increment triggers
DROP TRIGGER IF EXISTS trg_expenses_enforce_version_increment ON expenses;
CREATE TRIGGER trg_expenses_enforce_version_increment
BEFORE UPDATE ON expenses
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_expense_lines_enforce_version_increment ON expense_lines;
CREATE TRIGGER trg_expense_lines_enforce_version_increment
BEFORE UPDATE ON expense_lines
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_invoices_enforce_version_increment ON invoices;
CREATE TRIGGER trg_invoices_enforce_version_increment
BEFORE UPDATE ON invoices
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_invoice_extractions_enforce_version_increment ON invoice_extractions;
CREATE TRIGGER trg_invoice_extractions_enforce_version_increment
BEFORE UPDATE ON invoice_extractions
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DROP TRIGGER IF EXISTS trg_approval_steps_enforce_version_increment ON approval_steps;
CREATE TRIGGER trg_approval_steps_enforce_version_increment
BEFORE UPDATE ON approval_steps
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

-- Append-only triggers
DROP TRIGGER IF EXISTS trg_approval_actions_forbid_mutation ON approval_actions;
CREATE TRIGGER trg_approval_actions_forbid_mutation
BEFORE UPDATE OR DELETE ON approval_actions
FOR EACH ROW
EXECUTE FUNCTION app_private.forbid_update_delete();
