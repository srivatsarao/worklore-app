-- Run this SQL in your Supabase project's SQL Editor

create table if not exists public.experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_name text not null,
  role text not null,
  pasted_notes text not null default '',
  hidden_names jsonb not null default '[]'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  statuses jsonb not null default '{}'::jsonb,
  story_strength integer not null default 0,
  missing_elements jsonb not null default '[]'::jsonb,
  elements_state jsonb not null default '{}'::jsonb,
  messages jsonb not null default '[]'::jsonb,
  bullets jsonb not null default '[]'::jsonb,
  bullets_seeded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists experiences_user_updated_idx
  on public.experiences (user_id, updated_at desc);

alter table public.experiences enable row level security;

create policy "Users can view own experiences"
  on public.experiences
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own experiences"
  on public.experiences
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own experiences"
  on public.experiences
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own experiences"
  on public.experiences
  for delete
  using (auth.uid() = user_id);

-- Waitlist table for Pro early access signups
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text not null default 'pricing',
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;

revoke all on public.waitlist from anon, authenticated;
grant insert on public.waitlist to anon, authenticated;

create policy "Anyone can join the waitlist"
  on public.waitlist
  for insert
  to anon, authenticated
  with check (length(trim(email)) > 3);

