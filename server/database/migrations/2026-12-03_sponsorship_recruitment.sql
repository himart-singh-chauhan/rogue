-- Dec 3 (Curtis): paid Sponsorship & Advertising applications, ad rotations, and the Recruitment email list.
-- Prices, packages, placements and the tax rate live in system_settings ('sponsorship_config'), edited in admin.
-- Safe to run more than once.

-- 1. Sponsorship & Advertising applications (the public "Become a Sponsor" page)
create table if not exists sponsorship_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  company text not null,
  contact_name text,
  email text not null,
  phone text,
  website text,
  formats jsonb not null default '[]'::jsonb,      -- advertisement size / type fees (charged once)
  placements jsonb not null default '[]'::jsonb,   -- each chosen placement: package, campaign days, rotations, price
  ad_total numeric(10, 2) not null default 0,
  placement_total numeric(10, 2) not null default 0,
  subtotal numeric(10, 2) not null default 0,
  tax_rate numeric(6, 3) not null default 0,
  tax numeric(10, 2) not null default 0,
  total numeric(10, 2) not null default 0,
  start_date date,
  end_date date,
  preferred_time text,
  time_zone text,
  destination_url text,
  instructions text,
  files jsonb not null default '[]'::jsonb,        -- banners, logos, pictures and video commercials they uploaded
  status text not null default 'pending_payment',
  payment_id uuid,
  admin_note text,
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  sponsor_ids jsonb not null default '[]'::jsonb,  -- the ads created when the application is approved
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table sponsorship_applications drop constraint if exists sponsorship_applications_status_check;
alter table sponsorship_applications add constraint sponsorship_applications_status_check
  check (status in ('pending_payment', 'paid', 'approved', 'rejected', 'cancelled', 'refunded'));
create index if not exists sponsorship_applications_status_idx on sponsorship_applications (status, created_at desc);
alter table sponsorship_applications enable row level security;

-- 2. Payments can now be for a sponsorship
alter table payments drop constraint if exists payments_kind_check;
alter table payments add constraint payments_kind_check check (kind in ('shop', 'membership', 'submission', 'pack', 'sponsorship'));

-- 3. Ads rotate by their package: rotations per day and seconds on screen (banners 20 s; videos 10 / 30 / 60 s)
alter table sponsors add column if not exists daily_rotations integer;
alter table sponsors add column if not exists display_seconds integer;
alter table sponsors add column if not exists application_id uuid;

-- 4. Recruitment & Email Registration list (the public "Join the Ampex Community" page)
create table if not exists recruitment_contacts (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text not null,
  country text,
  category text not null,
  age_confirmed boolean not null default false,
  consent boolean not null default false,
  consent_at timestamptz,
  verified_at timestamptz,          -- they clicked the link in the confirmation email
  unsubscribed_at timestamptz,
  last_emailed_at timestamptz,
  source text,                       -- e.g. facebook, instagram (from ?src= on the shared link)
  created_at timestamptz not null default now()
);
create unique index if not exists recruitment_contacts_email_key on recruitment_contacts (lower(email));
create index if not exists recruitment_contacts_created_idx on recruitment_contacts (created_at desc);
alter table recruitment_contacts enable row level security;
