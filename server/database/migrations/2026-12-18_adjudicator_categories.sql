-- Adjudicators: the record categories each adjudicator is certified to judge
-- (Admin → Adjudicators → ⋮ → Certification Status).
alter table public.users add column if not exists adjudicator_categories text[];
