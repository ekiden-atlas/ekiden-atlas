-- Review and validate in a test database before applying to production.
BEGIN;

CREATE TABLE public.wsd_atlas_recruit_drafts (
  entry_year integer NOT NULL CHECK (entry_year = 2027),
  slot integer NOT NULL CHECK (slot BETWEEN 1 AND 4),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  school text NOT NULL DEFAULT '' CHECK (char_length(school) <= 160),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 12000),
  PRIMARY KEY (entry_year, slot)
);

ALTER TABLE public.wsd_atlas_recruit_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wsd_atlas_recruit_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.wsd_atlas_recruit_drafts TO authenticated;

CREATE POLICY recruit_drafts_admin_only ON public.wsd_atlas_recruit_drafts
  FOR ALL TO authenticated
  USING ((SELECT public.wsd_atlas_is_google_admin()))
  WITH CHECK ((SELECT public.wsd_atlas_is_google_admin()));

COMMIT;
