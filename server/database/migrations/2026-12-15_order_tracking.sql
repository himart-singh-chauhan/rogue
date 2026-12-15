-- Shop orders: keep the tracking number and shipping carrier entered in Admin → Orders → View full order.
alter table public.orders add column if not exists tracking_number text;
alter table public.orders add column if not exists carrier text;
