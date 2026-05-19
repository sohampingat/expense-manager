DROP TRIGGER IF EXISTS trg_business_events_forbid_mutation ON business_events;
CREATE TRIGGER trg_business_events_forbid_mutation
BEFORE UPDATE OR DELETE ON business_events
FOR EACH ROW
EXECUTE FUNCTION app_private.forbid_update_delete();

DROP TRIGGER IF EXISTS trg_audit_evidence_forbid_mutation ON audit_evidence;
CREATE TRIGGER trg_audit_evidence_forbid_mutation
BEFORE UPDATE OR DELETE ON audit_evidence
FOR EACH ROW
EXECUTE FUNCTION app_private.forbid_update_delete();

DROP TRIGGER IF EXISTS trg_vendor_status_history_forbid_mutation ON vendor_status_history;
CREATE TRIGGER trg_vendor_status_history_forbid_mutation
BEFORE UPDATE OR DELETE ON vendor_status_history
FOR EACH ROW
EXECUTE FUNCTION app_private.forbid_update_delete();
