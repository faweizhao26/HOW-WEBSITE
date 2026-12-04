BEGIN;

-- Keep guest images out of public storage and proposal-list responses.
CREATE TABLE cfp_intake.guest_proposal_photos (
  proposal_id uuid PRIMARY KEY REFERENCES public.sessions(id) ON DELETE CASCADE,
  jpeg bytea NOT NULL CHECK (octet_length(jpeg) BETWEEN 5 AND 524288)
);
ALTER TABLE cfp_intake.guest_proposal_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cfp_intake.guest_proposal_photos FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.enforce_cfp_submission()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_payload jsonb;
  v_deadline text;
  v_types jsonb;
  v_field text;
  v_details jsonb := NEW.proposal_details;
BEGIN
  IF current_user IN ('postgres','supabase_admin','service_role') OR private.is_admin() THEN RETURN NEW; END IF;
  IF NOT private.cfp_verified_submitter() THEN RAISE EXCEPTION 'cfp_email_not_verified' USING ERRCODE = '42501'; END IF;
  SELECT payload INTO v_payload FROM public.site_settings_releases WHERE is_current;
  IF NOT private.cfp_settings_valid(v_payload) THEN RAISE EXCEPTION 'cfp_settings_unavailable' USING ERRCODE = '23514'; END IF;
  v_deadline := nullif(v_payload->>'cfp_deadline', '');
  IF coalesce(nullif(v_payload->>'cfp_enabled', ''), 'true') = 'false' OR
    (v_deadline IS NOT NULL AND clock_timestamp() >= ((v_deadline::date + 1)::timestamp AT TIME ZONE 'Asia/Shanghai')) THEN
    RAISE EXCEPTION 'cfp_closed' USING ERRCODE = '23514';
  END IF;
  v_types := coalesce(nullif(v_payload->>'cfp_types', '')::jsonb, '["talk","workshop","panel","lightning"]'::jsonb);
  IF NOT (v_types ? NEW.type) OR NOT (
    (NEW.type = 'talk' AND NEW.duration IN (30,45))
    OR (NEW.type IN ('workshop','panel') AND NEW.duration IN (30,45,60))
    OR (NEW.type = 'lightning' AND NEW.duration = 5)
  ) THEN RAISE EXCEPTION 'cfp_option_not_allowed' USING ERRCODE = '23514'; END IF;

  IF jsonb_typeof(v_details) IS DISTINCT FROM 'object'
     OR (v_details - ARRAY['language','full_name','company','position','bio','outline','photo_url']) <> '{}'::jsonb
     OR coalesce(v_details->>'language','') NOT IN ('en','zh')
     OR NEW.title IS NULL OR NEW.title !~ '[^[:space:]]' OR length(NEW.title) > 200
     OR NEW.abstract IS NULL OR NEW.abstract !~ '[^[:space:]]' OR length(NEW.abstract) > 10000
     OR NEW.title_zh IS NOT NULL OR NEW.abstract_zh IS NOT NULL THEN
    RAISE EXCEPTION 'cfp_invalid_details' USING ERRCODE = '23514';
  END IF;
  FOREACH v_field IN ARRAY ARRAY['full_name','company','position','bio'] LOOP
    IF jsonb_typeof(v_details->v_field) IS DISTINCT FROM 'string'
       OR v_details->>v_field !~ '[^[:space:]]'
       OR length(v_details->>v_field) > (CASE v_field WHEN 'full_name' THEN 128 WHEN 'bio' THEN 4000 ELSE 200 END) THEN
      RAISE EXCEPTION 'cfp_invalid_details' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  IF v_details ? 'outline' AND (
    jsonb_typeof(v_details->'outline') IS DISTINCT FROM 'string' OR length(v_details->>'outline') > 6000
  ) THEN
    RAISE EXCEPTION 'cfp_invalid_details' USING ERRCODE = '23514';
  END IF;
  IF v_details->>'photo_url' IS NOT NULL AND (
    jsonb_typeof(v_details->'photo_url') <> 'string' OR length(v_details->>'photo_url') > 2048
    OR v_details->>'photo_url' !~ ('^https?://[^/@?#[:space:]]+/storage/v1/object/public/conference-media/avatars/' || NEW.user_id::text || '/[a-zA-Z0-9._-]+$')
  ) THEN RAISE EXCEPTION 'cfp_invalid_details' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION cfp_intake.submit_guest(p_proposal jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_email text := lower(btrim(p_proposal->>'email'));
  v_title text := btrim(p_proposal->>'title');
  v_abstract text := btrim(p_proposal->>'abstract');
  v_type text := p_proposal->>'type';
  v_minutes integer;
  v_details jsonb := p_proposal->'proposalDetails';
  v_release jsonb;
  v_types jsonb;
  v_deadline date;
  v_field text;
  v_time timestamptz;
  v_previous public.sessions%ROWTYPE;
  v_photo bytea;
BEGIN
  IF jsonb_typeof(p_proposal) IS DISTINCT FROM 'object'
    OR octet_length((p_proposal - 'guestPhoto')::text) > 100000
    OR (p_proposal - ARRAY['requestId','email','privacyAccepted','title','abstract','duration','type','proposalDetails','guestPhoto']) <> '{}'::jsonb
    OR p_proposal->'privacyAccepted' IS DISTINCT FROM 'true'::jsonb
    OR jsonb_typeof(p_proposal->'requestId') IS DISTINCT FROM 'string'
    OR jsonb_typeof(p_proposal->'email') IS DISTINCT FROM 'string'
    OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(v_email) > 254
    OR jsonb_typeof(p_proposal->'title') IS DISTINCT FROM 'string'
    OR v_title !~ '[^[:space:]]' OR length(v_title) > 200
    OR jsonb_typeof(p_proposal->'abstract') IS DISTINCT FROM 'string'
    OR v_abstract !~ '[^[:space:]]' OR length(v_abstract) > 10000
    OR jsonb_typeof(p_proposal->'duration') IS DISTINCT FROM 'number'
    OR (p_proposal->>'duration') !~ '^(5|30|45|60)$'
    OR v_type IS NULL OR v_type NOT IN ('talk','workshop','panel','lightning')
    OR jsonb_typeof(v_details) IS DISTINCT FROM 'object'
    OR (v_details - ARRAY['language','full_name','company','position','bio','outline','photo_url']) <> '{}'::jsonb
    OR coalesce(v_details->>'language','') NOT IN ('zh','en')
    OR v_details->'photo_url' IS DISTINCT FROM 'null'::jsonb THEN
    RAISE EXCEPTION 'cfp_guest_invalid' USING ERRCODE = '22023';
  END IF;
  IF p_proposal ? 'guestPhoto' THEN
    IF jsonb_typeof(p_proposal->'guestPhoto') IS DISTINCT FROM 'string'
      OR length(p_proposal->>'guestPhoto') > 699052 THEN
      RAISE EXCEPTION 'cfp_guest_invalid' USING ERRCODE = '22023';
    END IF;
    BEGIN
      v_photo := decode(p_proposal->>'guestPhoto', 'base64');
    EXCEPTION WHEN invalid_parameter_value OR invalid_text_representation THEN
      RAISE EXCEPTION 'cfp_guest_invalid' USING ERRCODE = '22023';
    END;
    IF octet_length(v_photo) NOT BETWEEN 5 AND 524288
      OR substr(v_photo, 1, 3) <> decode('ffd8ff', 'hex')
      OR substr(v_photo, greatest(1, octet_length(v_photo) - 1)) <> decode('ffd9', 'hex') THEN
      RAISE EXCEPTION 'cfp_guest_invalid' USING ERRCODE = '22023';
    END IF;
  END IF;

  v_id := (p_proposal->>'requestId')::uuid;
  v_minutes := (p_proposal->>'duration')::integer;
  IF NOT (v_details ? 'outline') THEN
    v_details := v_details || '{"outline":""}'::jsonb;
  END IF;
  FOREACH v_field IN ARRAY ARRAY['full_name','company','position','bio','outline'] LOOP
    IF jsonb_typeof(v_details->v_field) IS DISTINCT FROM 'string'
      OR (v_field <> 'outline' AND v_details->>v_field !~ '[^[:space:]]')
      OR length(v_details->>v_field) > (CASE v_field WHEN 'full_name' THEN 128 WHEN 'bio' THEN 4000 WHEN 'outline' THEN 6000 ELSE 200 END) THEN
      RAISE EXCEPTION 'cfp_guest_invalid' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- Serialize the quota check and write so simultaneous anonymous requests cannot exceed it.
  PERFORM pg_advisory_xact_lock(hashtextextended('how:cfp:guest-intake', 0));
  SELECT * INTO v_previous FROM public.sessions WHERE id = v_id;
  IF FOUND THEN
    IF v_previous.user_id IS NOT NULL OR v_previous.guest_email IS DISTINCT FROM v_email
      OR ROW(v_previous.title, v_previous.abstract, v_previous.type, v_previous.duration, v_previous.proposal_details - 'has_guest_photo')
        IS DISTINCT FROM ROW(v_title, v_abstract, v_type, v_minutes, v_details)
      OR v_photo IS DISTINCT FROM (SELECT jpeg FROM cfp_intake.guest_proposal_photos WHERE proposal_id = v_id) THEN
      RAISE EXCEPTION 'cfp_guest_conflict' USING ERRCODE = '22023';
    END IF;
    RETURN v_id;
  END IF;

  SELECT payload INTO v_release FROM public.site_settings_releases WHERE is_current;
  IF NOT private.cfp_settings_valid(v_release) THEN
    RAISE EXCEPTION 'cfp_settings_unavailable' USING ERRCODE = '23514';
  END IF;
  v_time := clock_timestamp();
  v_deadline := nullif(v_release->>'cfp_deadline','')::date;
  IF coalesce(nullif(v_release->>'cfp_enabled',''),'true') = 'false'
    OR (v_deadline IS NOT NULL AND v_time >= ((v_deadline + 1)::timestamp AT TIME ZONE 'Asia/Shanghai')) THEN
    RAISE EXCEPTION 'cfp_closed' USING ERRCODE = '23514';
  END IF;
  v_types := coalesce(nullif(v_release->>'cfp_types','')::jsonb, '["talk","workshop","panel","lightning"]'::jsonb);
  IF NOT (v_types ? v_type) OR NOT (
    (v_type = 'talk' AND v_minutes IN (30,45))
    OR (v_type IN ('workshop','panel') AND v_minutes IN (30,45,60))
    OR (v_type = 'lightning' AND v_minutes = 5)
  ) THEN RAISE EXCEPTION 'cfp_option_not_allowed' USING ERRCODE = '23514'; END IF;

  IF (SELECT count(*) FROM (SELECT 1 FROM public.sessions
      WHERE guest_email = v_email AND created_at > v_time - interval '1 hour' LIMIT 5) recent) >= 5
    OR (SELECT count(*) FROM (SELECT 1 FROM public.sessions
      WHERE guest_email IS NOT NULL AND created_at > v_time - interval '10 minutes' LIMIT 60) recent) >= 60 THEN
    RAISE EXCEPTION 'cfp_guest_rate_limit' USING ERRCODE = 'PT429';
  END IF;

  IF v_photo IS NOT NULL THEN
    v_details := v_details || '{"has_guest_photo":true}'::jsonb;
  END IF;
  INSERT INTO public.sessions(id, guest_email, title, abstract, type, duration, proposal_details, status, publication_status, created_at)
    VALUES (v_id, v_email, v_title, v_abstract, v_type, v_minutes, v_details, 'pending', 'draft', v_time);
  IF v_photo IS NOT NULL THEN
    INSERT INTO cfp_intake.guest_proposal_photos (proposal_id, jpeg) VALUES (v_id, v_photo);
  END IF;
  RETURN v_id;
END;
$$;

CREATE FUNCTION private.read_guest_proposal_photo(p_proposal_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT encode(jpeg, 'base64') FROM cfp_intake.guest_proposal_photos WHERE proposal_id = p_proposal_id);
END;
$$;

CREATE FUNCTION public.read_guest_proposal_photo(p_proposal_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.read_guest_proposal_photo(p_proposal_id); $$;

REVOKE ALL ON FUNCTION private.read_guest_proposal_photo(uuid), public.read_guest_proposal_photo(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.read_guest_proposal_photo(uuid), public.read_guest_proposal_photo(uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
