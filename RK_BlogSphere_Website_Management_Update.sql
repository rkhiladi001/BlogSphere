-- RK BLOGSPHERE WEBSITE MANAGEMENT BUILDER
-- Run in Supabase SQL Editor after the earlier Website Management setup.
-- Verified against the supplied schema: homepage_sections.status is BOOLEAN.
-- Existing Super Admin policies must already be installed and public.is_admin() must exist.

BEGIN;

-- Ensure the draft fields used by the Admin Builder exist.
ALTER TABLE public.website_pages
    ADD COLUMN IF NOT EXISTS draft_title TEXT,
    ADD COLUMN IF NOT EXISTS draft_slug TEXT,
    ADD COLUMN IF NOT EXISTS draft_content JSONB,
    ADD COLUMN IF NOT EXISTS draft_seo_data JSONB,
    ADD COLUMN IF NOT EXISTS draft_updated_at TIMESTAMPTZ;

ALTER TABLE public.homepage_sections
    ADD COLUMN IF NOT EXISTS draft_section_type TEXT,
    ADD COLUMN IF NOT EXISTS draft_configuration JSONB,
    ADD COLUMN IF NOT EXISTS draft_display_order INTEGER,
    ADD COLUMN IF NOT EXISTS draft_updated_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.save_homepage_section_draft(
    p_section_id TEXT,
    p_section_type TEXT,
    p_configuration JSONB,
    p_display_order INTEGER
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_id TEXT;
    v_old JSONB;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access denied: Admin only';
    END IF;

    IF NULLIF(TRIM(p_section_type), '') IS NULL THEN
        RAISE EXCEPTION 'Section type is required';
    END IF;
    IF p_display_order IS NULL OR p_display_order < 0 OR p_display_order > 9999 THEN
        RAISE EXCEPTION 'Display order must be between 0 and 9999';
    END IF;

    IF p_section_id IS NULL OR BTRIM(p_section_id) = '' THEN
        INSERT INTO public.homepage_sections (
            section_type, section_configuration, display_order, status,
            draft_section_type, draft_configuration, draft_display_order, draft_updated_at
        ) VALUES (
            TRIM(p_section_type), '{}'::JSONB, p_display_order, FALSE,
            TRIM(p_section_type), COALESCE(p_configuration, '{}'::JSONB), p_display_order, NOW()
        ) RETURNING id::TEXT INTO v_id;
    ELSE
        SELECT TO_JSONB(s) INTO v_old
        FROM public.homepage_sections AS s
        WHERE s.id::TEXT = p_section_id;
        IF v_old IS NULL THEN
            RAISE EXCEPTION 'Homepage section not found';
        END IF;
        UPDATE public.homepage_sections
        SET draft_section_type = TRIM(p_section_type),
            draft_configuration = COALESCE(p_configuration, '{}'::JSONB),
            draft_display_order = p_display_order,
            draft_updated_at = NOW()
        WHERE id::TEXT = p_section_id
        RETURNING id::TEXT INTO v_id;
    END IF;

    INSERT INTO public.website_activity_logs (admin_id, action, module, old_value, new_value)
    VALUES (
        auth.uid(), 'save_homepage_draft', 'homepage_sections', v_old,
        jsonb_build_object('section_id', v_id, 'section_type', p_section_type, 'display_order', p_display_order)
    );
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_homepage_section(p_section_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_old JSONB;
    v_new JSONB;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access denied: Admin only';
    END IF;

    SELECT TO_JSONB(s) INTO v_old
    FROM public.homepage_sections AS s
    WHERE s.id::TEXT = p_section_id;
    IF v_old IS NULL THEN
        RAISE EXCEPTION 'Homepage section not found';
    END IF;
    IF v_old ->> 'draft_updated_at' IS NULL THEN
        RAISE EXCEPTION 'No saved draft found';
    END IF;

    UPDATE public.homepage_sections
    SET section_type = draft_section_type,
        section_configuration = draft_configuration,
        display_order = draft_display_order,
        status = TRUE,
        draft_section_type = NULL,
        draft_configuration = NULL,
        draft_display_order = NULL,
        draft_updated_at = NULL
    WHERE id::TEXT = p_section_id
    RETURNING TO_JSONB(homepage_sections.*) INTO v_new;

    INSERT INTO public.website_activity_logs (admin_id, action, module, old_value, new_value)
    VALUES (auth.uid(), 'publish_homepage_section', 'homepage_sections', v_old, v_new);

    RETURN jsonb_build_object('success', TRUE, 'message', 'Homepage section published', 'section_id', p_section_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.unpublish_homepage_section(p_section_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_old JSONB;
    v_new JSONB;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access denied: Admin only';
    END IF;

    SELECT TO_JSONB(s) INTO v_old
    FROM public.homepage_sections AS s
    WHERE s.id::TEXT = p_section_id;
    IF v_old IS NULL THEN
        RAISE EXCEPTION 'Homepage section not found';
    END IF;

    UPDATE public.homepage_sections
    SET status = FALSE
    WHERE id::TEXT = p_section_id
    RETURNING TO_JSONB(homepage_sections.*) INTO v_new;

    INSERT INTO public.website_activity_logs (admin_id, action, module, old_value, new_value)
    VALUES (auth.uid(), 'unpublish_homepage_section', 'homepage_sections', v_old, v_new);

    RETURN jsonb_build_object('success', TRUE, 'message', 'Homepage section unpublished', 'section_id', p_section_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_homepage_section_draft(TEXT, TEXT, JSONB, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_homepage_section(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unpublish_homepage_section(TEXT) TO authenticated;

COMMIT;
