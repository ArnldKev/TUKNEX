-- Acknowledged quick references are preliminary interest, never commercial approval.
ALTER TABLE discovery_interviews ADD COLUMN quick_estimate jsonb;
ALTER TABLE discovery_interviews ADD CONSTRAINT discovery_quick_estimate_object CHECK(quick_estimate IS NULL OR jsonb_typeof(quick_estimate)='object');
CREATE FUNCTION discovery_preserve_quick_reference() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.quick_estimate IS DISTINCT FROM NEW.quick_estimate THEN
  RAISE EXCEPTION 'Acknowledged quick estimate snapshots are immutable';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER discovery_quick_estimate_immutable BEFORE UPDATE OF quick_estimate ON discovery_interviews FOR EACH ROW EXECUTE FUNCTION discovery_preserve_quick_reference();
