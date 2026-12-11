-- Record Media Use Disclaimer (Curtis, Dec 10): members must tick the disclaimer before a record can be submitted;
-- the time they agreed and the exact wording they agreed to are kept with the record.
alter table public.records add column if not exists media_consent_at timestamptz;
alter table public.records add column if not exists media_consent_text text;
