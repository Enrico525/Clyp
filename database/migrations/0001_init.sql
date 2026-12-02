-- Clyp — schema inicial. Aplicado no projeto Supabase "clyp" em 2026-12-01.
-- Arquivos de mídia NÃO ficam aqui: só metadados. A pasta local é <storage>/projects/<id>.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text check (char_length(description) <= 2000),
  aspect_ratio text not null default '16:9' check (aspect_ratio in ('16:9', '9:16', '1:1', '4:5')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_owner_idx on public.projects (owner_id, updated_at desc);

create type public.job_status as enum ('queued', 'running', 'succeeded', 'failed', 'cancelled');

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  parent_id uuid references public.jobs (id) on delete cascade, -- etapas de um pipeline
  kind text not null,                -- ex.: llm, script, scene_plan, image, video, tts, subtitles, render
  status public.job_status not null default 'queued',
  progress real not null default 0 check (progress between 0 and 1),
  input jsonb not null default '{}',
  output jsonb,
  error text,
  attempts int not null default 0,
  machine_id text,                   -- PC que executou
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index jobs_owner_idx on public.jobs (owner_id, created_at desc);
create index jobs_queue_idx on public.jobs (status, created_at) where status = 'queued';
create index jobs_project_idx on public.jobs (project_id);
create index jobs_parent_idx on public.jobs (parent_id);

create table public.job_logs (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.jobs (id) on delete cascade,
  level text not null default 'info',
  message text not null,
  created_at timestamptz not null default now()
);
create index job_logs_job_idx on public.job_logs (job_id, id);

create table public.user_settings (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- RLS: cada usuário autenticado só enxerga os próprios dados.
alter table public.projects enable row level security;
alter table public.jobs enable row level security;
alter table public.job_logs enable row level security;
alter table public.user_settings enable row level security;

create policy "own projects" on public.projects for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own jobs" on public.jobs for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own job logs" on public.job_logs for all to authenticated
  using (exists (select 1 from public.jobs j where j.id = job_id and j.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.jobs j where j.id = job_id and j.owner_id = (select auth.uid())));
create policy "own settings" on public.user_settings for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
