-- ===========================================================================
-- Daynest: Goals & Planner
--
--   goals ─1:n─ goal_milestones
--     │              │
--     └──── tasks ───┘   (tasks.goal_id, tasks.milestone_id — optional)
--
-- A goal's action items are ordinary tasks, so they appear everywhere tasks
-- do (Today, Upcoming, Calendar, Search) without duplicate records.
-- Ownership is enforced between tables with composite (id, user_id) keys,
-- like lists and calendars. Removing a goal or milestone never removes
-- tasks: their reference is cleared (on delete set null), and the app
-- soft-deletes (deleted_at) so other devices learn about it.
-- ===========================================================================

create table public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 1 and 120),
  description   text not null default '' check (char_length(description) <= 2000),
  category      text not null default '' check (char_length(category) <= 40),
  start_date    date,
  target_date   date,
  priority      text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  color         text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  icon          text check (char_length(icon) <= 40),
  notes         text not null default '' check (char_length(notes) <= 20000),
  status        text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  position      integer not null default 0,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  check (target_date is null or start_date is null or target_date >= start_date),
  unique (id, user_id)
);
create index goals_user_updated_idx on public.goals (user_id, updated_at);

create table public.goal_milestones (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id       uuid not null,
  title         text not null check (char_length(btrim(title)) between 1 and 120),
  description   text not null default '' check (char_length(description) <= 2000),
  due_date      date,
  position      integer not null default 0,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade,
  unique (id, user_id)
);
create index goal_milestones_user_updated_idx on public.goal_milestones (user_id, updated_at);
create index goal_milestones_goal_idx on public.goal_milestones (goal_id);

-- Tasks: optional link to a goal / milestone, plus time estimates.
alter table public.tasks
  add column goal_id          uuid,
  add column milestone_id     uuid,
  add column estimate_minutes integer check (estimate_minutes between 0 and 100000),
  add column actual_minutes   integer check (actual_minutes between 0 and 100000),
  add constraint tasks_goal_fk foreign key (goal_id, user_id)
    references public.goals (id, user_id) on delete set null (goal_id),
  add constraint tasks_milestone_fk foreign key (milestone_id, user_id)
    references public.goal_milestones (id, user_id) on delete set null (milestone_id),
  -- A milestone only makes sense inside its goal.
  add constraint tasks_milestone_needs_goal check (milestone_id is null or goal_id is not null);
create index tasks_goal_idx on public.tasks (goal_id) where goal_id is not null;
create index tasks_milestone_idx on public.tasks (milestone_id) where milestone_id is not null;

-- Server-owned timestamps, owners that never change.
create trigger goals_updated_at before update on public.goals for each row execute function public.set_updated_at();
create trigger goals_updated_at_insert before insert on public.goals for each row execute function public.set_updated_at();
create trigger goal_milestones_updated_at before update on public.goal_milestones for each row execute function public.set_updated_at();
create trigger goal_milestones_updated_at_insert before insert on public.goal_milestones for each row execute function public.set_updated_at();
create trigger goals_owner before update on public.goals for each row execute function public.prevent_owner_change();
create trigger goal_milestones_owner before update on public.goal_milestones for each row execute function public.prevent_owner_change();

-- Row Level Security: owner-only, like every other table.
alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;
revoke all on public.goals, public.goal_milestones from anon;

do $$
declare
  t text;
begin
  foreach t in array array['goals', 'goal_milestones']
  loop
    execute format('create policy "%1$s: read own" on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: insert own" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: update own" on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: delete own" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

alter publication supabase_realtime add table public.goals, public.goal_milestones;
