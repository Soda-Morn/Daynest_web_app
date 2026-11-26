-- ===========================================================================
-- Daynest: make habits syncable
--
-- Devices pull changes by `updated_at` (see 20261117000003). `habits` already
-- has it; `habit_logs` did not, so a device could never learn that a day was
-- checked or unchecked elsewhere. Unchecking a day sets `completed = false`
-- (an update, not a delete), so incremental pulls see it.
-- ===========================================================================

alter table public.habit_logs add column updated_at timestamptz not null default now();

-- Optional time of day; habits with a time are shown on the calendar.
alter table public.habits add column time time;

create trigger habit_logs_updated_at before update on public.habit_logs for each row execute function public.set_updated_at();
create trigger habit_logs_updated_at_insert before insert on public.habit_logs for each row execute function public.set_updated_at();

create index habits_user_updated_idx on public.habits (user_id, updated_at);
create index habit_logs_user_updated_idx on public.habit_logs (user_id, updated_at);

-- Live updates across devices (RLS still limits each client to its own rows).
alter publication supabase_realtime add table public.habits, public.habit_logs;
