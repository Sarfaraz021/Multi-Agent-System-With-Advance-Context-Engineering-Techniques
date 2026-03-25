-- ChatGPT Replica — Supabase schema
-- Run in SQL Editor (Dashboard → SQL) or via `psql` against your project.
-- Prerequisites: create a Supabase project; Auth is managed by Supabase Auth (auth.users).
--
-- Authentication (email / password, OAuth, etc.):
--   Stored by Supabase in the auth schema (e.g. auth.users: email, encrypted password hash,
--   email confirmation). Do NOT duplicate passwords into public tables. This file only defines
--   public.* app data keyed by auth.users.id (see profiles, chat_sessions, …).

-- ---------------------------------------------------------------------------
-- 1. Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists vector;

-- ---------------------------------------------------------------------------
-- 2. Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users read own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Chat sessions & messages
-- ---------------------------------------------------------------------------
create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_sessions_user_id_idx on public.chat_sessions (user_id);

alter table public.chat_sessions enable row level security;

create policy "Users manage own sessions"
  on public.chat_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_session_id_idx on public.chat_messages (session_id);

alter table public.chat_messages enable row level security;

create policy "Users manage own messages"
  on public.chat_messages for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 4. Uploaded documents & chunks (RAG) — vector(1536) for Cohere embed-v4.0
-- ---------------------------------------------------------------------------
create table if not exists public.user_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  filename text not null,
  mime_type text,
  byte_size bigint,
  created_at timestamptz not null default now()
);

create index if not exists user_documents_user_id_idx on public.user_documents (user_id);

alter table public.user_documents enable row level security;

create policy "Users manage own documents"
  on public.user_documents for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid not null references public.user_documents (id) on delete cascade,
  chunk_index int not null,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  embedding vector(1536) not null
);

create index if not exists document_chunks_user_id_idx on public.document_chunks (user_id);
create index if not exists document_chunks_document_id_idx on public.document_chunks (document_id);

-- IVFFLAT index for cosine similarity (create after some data exists, or use lists=100)
-- create index if not exists document_chunks_embedding_idx
--   on public.document_chunks using ivfflat (embedding vector_cosine_ops) with (lists = 100);

alter table public.document_chunks enable row level security;

create policy "Users manage own chunks"
  on public.document_chunks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Similarity search (cosine distance operator). Called from backend with service role or via RPC.
create or replace function public.match_document_chunks(
  query_embedding vector(1536),
  match_count int default 8,
  p_user_id uuid default null
)
returns table (
  id uuid,
  content text,
  similarity float8,
  document_id uuid
)
language sql
stable
parallel safe
as $$
  select
    dc.id,
    dc.content,
    1 - (dc.embedding <=> query_embedding) as similarity,
    dc.document_id
  from public.document_chunks dc
  where dc.user_id = p_user_id
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

-- Grant execute for authenticated clients (optional, if calling RPC from PostgREST with user JWT)
grant execute on function public.match_document_chunks(vector, int, uuid) to authenticated;
grant execute on function public.match_document_chunks(vector, int, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Optional: user preference memory (text + embedding) — extend later
-- ---------------------------------------------------------------------------
-- Example:
-- create table public.user_preference_memory (
--   id uuid primary key default gen_random_uuid(),
--   user_id uuid not null references auth.users (id) on delete cascade,
--   content text not null,
--   embedding vector(1536),
--   created_at timestamptz not null default now()
-- );
