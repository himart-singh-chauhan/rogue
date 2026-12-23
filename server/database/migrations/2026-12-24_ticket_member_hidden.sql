-- Curtis, Dec 23: members can delete passes from Profile → My Event Passes.
-- Deleting only hides the pass from the member's own list: the ticket, its payment and the order are kept,
-- and admins still see it in Admin → Tickets.
alter table public.tickets add column if not exists hidden_by_member_at timestamptz;
