BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.registrations
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN external_event_key text,
  ADD COLUMN external_ticket_id text,
  ADD COLUMN external_ticket_type text,
  ADD CONSTRAINT registrations_external_origin_check CHECK (
    (user_id IS NOT NULL AND external_event_key IS NULL AND external_ticket_id IS NULL AND external_ticket_type IS NULL)
    OR
    (user_id IS NULL AND external_event_key IS NOT NULL AND external_event_key ~ '^[A-Za-z0-9_.-]{1,80}$'
      AND external_ticket_id IS NOT NULL AND length(btrim(external_ticket_id)) BETWEEN 1 AND 160
      AND (external_ticket_type IS NULL OR length(external_ticket_type) <= 120))
  );
CREATE UNIQUE INDEX registrations_external_ticket_uidx
  ON public.registrations (external_event_key, external_ticket_id) WHERE external_event_key IS NOT NULL;

-- The caller remains subject to the existing administrator registration policies.
CREATE OR REPLACE FUNCTION public.import_external_registrations(p_event_key text, p_rows jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_patch jsonb;
  v_count integer;
BEGIN
  IF (SELECT private.is_admin()) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE = '42501';
  END IF;
  IF p_event_key IS NULL OR p_event_key !~ '^[A-Za-z0-9_.-]{1,80}$'
    OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid registration import' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'invalid registration import size' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) AS r(item) WHERE jsonb_typeof(item) IS DISTINCT FROM 'object') THEN
    RAISE EXCEPTION 'invalid registration import row' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rows) AS r(item)
    WHERE (item - ARRAY['ticket','name','email','phone','company','position','ticket_type','status']) <> '{}'::jsonb
      OR EXISTS (SELECT 1 FROM jsonb_each(item) AS f(key,value) WHERE jsonb_typeof(value) NOT IN ('string','null'))
      OR jsonb_typeof(item->'ticket') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'name') IS DISTINCT FROM 'string'
      OR length(btrim(item->>'ticket')) NOT BETWEEN 1 AND 160 OR item->>'ticket' ~ '[[:cntrl:]]'
      OR length(btrim(item->>'name')) NOT BETWEEN 1 AND 128
      OR (item->>'email' IS NOT NULL AND (length(item->>'email') > 254 OR item->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
      OR (item->>'phone' IS NOT NULL AND item->>'phone' !~ '^\+?[0-9]{5,24}$')
      OR length(item->>'company') > 200 OR length(item->>'position') > 200 OR length(item->>'ticket_type') > 120
      OR item->>'status' NOT IN ('confirmed','cancelled')
  ) THEN
    RAISE EXCEPTION 'invalid registration import row' USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_object_agg(btrim(item->>'ticket'), item) INTO v_patch FROM jsonb_array_elements(p_rows) AS r(item);
  IF (SELECT count(*) FROM jsonb_object_keys(v_patch)) <> jsonb_array_length(p_rows) THEN
    RAISE EXCEPTION 'duplicate ticket in registration import' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.registrations AS current (
    user_id, external_event_key, external_ticket_id, external_ticket_type, name, email, phone, company, position, status
  )
  SELECT NULL, p_event_key, patch.ticket, patch.item->>'ticket_type', btrim(patch.item->>'name'),
    coalesce(lower(patch.item->>'email'), ''), coalesce(patch.item->>'phone', ''),
    patch.item->>'company', patch.item->>'position', coalesce(patch.item->>'status', 'confirmed')
  FROM jsonb_each(v_patch) AS patch(ticket, item)
  ORDER BY patch.ticket
  ON CONFLICT (external_event_key, external_ticket_id) WHERE external_event_key IS NOT NULL DO UPDATE SET
    name = excluded.name,
    external_ticket_type = coalesce(excluded.external_ticket_type, current.external_ticket_type),
    email = coalesce(nullif(excluded.email, ''), current.email),
    phone = coalesce(nullif(excluded.phone, ''), current.phone),
    company = coalesce(excluded.company, current.company),
    position = coalesce(excluded.position, current.position),
    status = coalesce(v_patch->excluded.external_ticket_id->>'status', current.status);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.import_external_registrations(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.import_external_registrations(text, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
