-- Mirahmad Agent: owner-scoped persistent data schema.
-- Applied to the connected Supabase project and verified with RLS checks.

create table if not exists public.agent_project_memory (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (category in ('decision','project','preference','task','risk')),
  note text not null check (char_length(note) between 5 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_project_memory_owner_created_idx
  on public.agent_project_memory (owner_id, created_at desc);

alter table public.agent_project_memory enable row level security;

drop policy if exists "owner reads own project memory" on public.agent_project_memory;
create policy "owner reads own project memory"
  on public.agent_project_memory for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "owner inserts own project memory" on public.agent_project_memory;
create policy "owner inserts own project memory"
  on public.agent_project_memory for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "owner updates own project memory" on public.agent_project_memory;
create policy "owner updates own project memory"
  on public.agent_project_memory for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "owner deletes own project memory" on public.agent_project_memory;
create policy "owner deletes own project memory"
  on public.agent_project_memory for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.agent_project_memory to authenticated;

create table if not exists public.agent_action_proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  target text not null check (target in ('cloudflare','website','github','database','security','files')),
  summary text not null check (char_length(summary) between 10 and 1200),
  risk text not null check (risk in ('low','medium','high','critical')),
  status text not null default 'proposed' check (status in ('proposed','approved','rejected','executed','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_action_proposals_owner_created_idx
  on public.agent_action_proposals (owner_id, created_at desc);

alter table public.agent_action_proposals enable row level security;

drop policy if exists "owner reads own action proposals" on public.agent_action_proposals;
create policy "owner reads own action proposals"
  on public.agent_action_proposals for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "owner creates own action proposals" on public.agent_action_proposals;
create policy "owner creates own action proposals"
  on public.agent_action_proposals for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "owner updates own action proposals" on public.agent_action_proposals;
create policy "owner updates own action proposals"
  on public.agent_action_proposals for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

grant select, insert, update on public.agent_action_proposals to authenticated;

create table if not exists public.agent_audit (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event text not null check (char_length(event) between 1 and 120),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists agent_audit_owner_created_idx
  on public.agent_audit (owner_id, created_at desc);

alter table public.agent_audit enable row level security;

drop policy if exists "owner reads own audit events" on public.agent_audit;
create policy "owner reads own audit events"
  on public.agent_audit for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "owner appends own audit events" on public.agent_audit;
create policy "owner appends own audit events"
  on public.agent_audit for insert to authenticated
  with check ((select auth.uid()) = owner_id);

grant select, insert on public.agent_audit to authenticated;
grant usage, select on sequence public.agent_audit_id_seq to authenticated;
