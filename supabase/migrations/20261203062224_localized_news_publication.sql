ALTER TABLE public.published_news_posts
  ADD COLUMN published_at_en TIMESTAMPTZ,
  ADD COLUMN published_at_zh TIMESTAMPTZ,
  ADD COLUMN cover_url_en TEXT,
  ADD COLUMN cover_url_zh TEXT;

-- Keep only the languages that already had a complete public article.
UPDATE public.published_news_posts
SET published_at_en = CASE WHEN btrim(title) <> '' AND btrim(content) <> '' THEN published_at END,
    published_at_zh = CASE WHEN btrim(title_zh) <> '' AND btrim(content_zh) <> '' THEN published_at END,
    cover_url_en = CASE WHEN btrim(title) <> '' AND btrim(content) <> '' THEN cover_url END,
    cover_url_zh = CASE WHEN btrim(title_zh) <> '' AND btrim(content_zh) <> '' THEN cover_url END;

CREATE FUNCTION private.set_news_locale_publication(
  p_post_id UUID, p_locale TEXT, p_publish BOOLEAN, p_published_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_draft public.news_posts%ROWTYPE;
  v_live public.published_news_posts%ROWTYPE;
  v_time TIMESTAMPTZ;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE = '42501';
  END IF;
  IF p_locale IS NULL OR p_locale NOT IN ('en', 'zh') OR p_publish IS NULL THEN
    RAISE EXCEPTION 'invalid news locale action' USING ERRCODE = '22023';
  END IF;

  PERFORM private.lock_publication_tables();
  SELECT * INTO STRICT v_draft FROM public.news_posts WHERE id = p_post_id;
  SELECT * INTO v_live FROM public.published_news_posts WHERE id = p_post_id;

  -- Copy or remove only the selected language. Never expose the other draft.
  IF p_locale = 'zh' THEN
    IF p_publish AND (NULLIF(btrim(v_draft.title_zh), '') IS NULL OR NULLIF(btrim(v_draft.content_zh), '') IS NULL) THEN
      RAISE EXCEPTION 'news locale requires a title and body' USING ERRCODE = '22023';
    END IF;
    v_live.title_zh := CASE WHEN p_publish THEN v_draft.title_zh END;
    v_live.content_zh := CASE WHEN p_publish THEN v_draft.content_zh END;
    v_live.cover_url_zh := CASE WHEN p_publish THEN v_draft.cover_url END;
    v_live.published_at_zh := CASE WHEN p_publish THEN COALESCE(p_published_at, v_live.published_at_zh, now()) END;
  ELSE
    IF p_publish AND (NULLIF(btrim(v_draft.title), '') IS NULL OR NULLIF(btrim(v_draft.content), '') IS NULL) THEN
      RAISE EXCEPTION 'news locale requires a title and body' USING ERRCODE = '22023';
    END IF;
    v_live.title := CASE WHEN p_publish THEN v_draft.title ELSE '' END;
    v_live.content := CASE WHEN p_publish THEN v_draft.content ELSE '' END;
    v_live.cover_url_en := CASE WHEN p_publish THEN v_draft.cover_url END;
    v_live.published_at_en := CASE WHEN p_publish THEN COALESCE(p_published_at, v_live.published_at_en, now()) END;
  END IF;

  v_time := LEAST(v_live.published_at_en, v_live.published_at_zh);
  IF v_time IS NULL THEN
    DELETE FROM public.published_news_posts WHERE id = p_post_id;
  ELSE
    INSERT INTO public.published_news_posts (
      id, title, title_zh, content, content_zh, cover_url, published_at,
      published_at_en, published_at_zh, cover_url_en, cover_url_zh
    ) VALUES (
      p_post_id,
      CASE WHEN v_live.published_at_en IS NOT NULL THEN v_live.title ELSE '' END,
      CASE WHEN v_live.published_at_zh IS NOT NULL THEN v_live.title_zh END,
      CASE WHEN v_live.published_at_en IS NOT NULL THEN v_live.content ELSE '' END,
      CASE WHEN v_live.published_at_zh IS NOT NULL THEN v_live.content_zh END,
      COALESCE(v_live.cover_url_en, v_live.cover_url_zh), v_time,
      v_live.published_at_en, v_live.published_at_zh, v_live.cover_url_en, v_live.cover_url_zh
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title, title_zh = EXCLUDED.title_zh,
      content = EXCLUDED.content, content_zh = EXCLUDED.content_zh,
      cover_url = EXCLUDED.cover_url, published_at = EXCLUDED.published_at,
      published_at_en = EXCLUDED.published_at_en, published_at_zh = EXCLUDED.published_at_zh,
      cover_url_en = EXCLUDED.cover_url_en, cover_url_zh = EXCLUDED.cover_url_zh;
  END IF;

  UPDATE public.news_posts
  SET publication_status = CASE WHEN v_time IS NULL THEN 'draft' ELSE 'published' END,
      published_at = v_time,
      published_by = CASE WHEN v_time IS NOT NULL THEN auth.uid() END
  WHERE id = p_post_id;
  RETURN p_post_id;
END;
$$;

CREATE FUNCTION public.set_news_locale_publication(p_post_id UUID, p_locale TEXT, p_publish BOOLEAN)
RETURNS UUID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT private.set_news_locale_publication(p_post_id, p_locale, p_publish);
$$;

REVOKE ALL ON FUNCTION private.set_news_locale_publication(UUID, TEXT, BOOLEAN, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_news_locale_publication(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.set_news_locale_publication(UUID, TEXT, BOOLEAN, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_news_locale_publication(UUID, TEXT, BOOLEAN) TO authenticated;

-- Older clients can still publish a whole article, but incomplete languages are never public.
CREATE OR REPLACE FUNCTION private.publish_news_post(p_post_id UUID, p_published_at TIMESTAMPTZ DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post public.news_posts%ROWTYPE;
  v_en BOOLEAN;
  v_zh BOOLEAN;
  v_time TIMESTAMPTZ;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'administrator access required' USING ERRCODE = '42501';
  END IF;
  PERFORM private.lock_publication_tables();
  SELECT * INTO STRICT v_post FROM public.news_posts WHERE id = p_post_id;
  v_en := COALESCE(btrim(v_post.title) <> '' AND btrim(v_post.content) <> '', FALSE);
  v_zh := COALESCE(btrim(v_post.title_zh) <> '' AND btrim(v_post.content_zh) <> '', FALSE);
  IF NOT v_en AND NOT v_zh THEN
    RAISE EXCEPTION 'news requires a title and body' USING ERRCODE = '22023';
  END IF;

  v_time := COALESCE(p_published_at, v_post.published_at, now());
  PERFORM private.set_news_locale_publication(p_post_id, 'en', v_en, v_time);
  PERFORM private.set_news_locale_publication(p_post_id, 'zh', v_zh, v_time);
  RETURN p_post_id;
END;
$$;
