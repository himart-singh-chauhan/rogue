-- Dec 1 (Curtis): Contact Us inbox in admin, attachments you can open, and sponsors in your own order.
-- Safe to run more than once.

-- 1. Contact messages: status (new / read / replied / archived), your reply, and the attached files
alter table contact_messages add column if not exists status text not null default 'new';
alter table contact_messages drop constraint if exists contact_messages_status_check;
alter table contact_messages add constraint contact_messages_status_check check (status in ('new', 'read', 'replied', 'archived'));
alter table contact_messages add column if not exists attachments jsonb not null default '[]'::jsonb;
alter table contact_messages add column if not exists read_at timestamptz;
alter table contact_messages add column if not exists replied_at timestamptz;
alter table contact_messages add column if not exists reply text;
alter table contact_messages add column if not exists replied_by uuid references users(id) on delete set null;
create index if not exists contact_messages_created_idx on contact_messages (created_at desc);

-- 2. A private place for files people attach on the Contact page (opened through short-lived links only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contact-files', 'contact-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- 3. Sponsors & Ads: the order you arrange them in (Admin → Sponsors & Ads → Arrange order)
alter table sponsors add column if not exists sort_order integer;
