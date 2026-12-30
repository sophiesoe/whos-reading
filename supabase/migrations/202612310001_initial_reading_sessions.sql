create extension if not exists pg_trgm with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 2 and 40),
  created_at timestamptz not null default now()
);
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  author text not null check (char_length(trim(author)) between 1 and 200),
  created_at timestamptz not null default now()
);
create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  position integer not null check (position > 0),
  unique (session_id, position)
);
create table public.memberships (
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  current_chapter_id uuid references public.chapters(id) on delete restrict,
  joined_at timestamptz not null default now(),
  progress_updated_at timestamptz,
  primary key (session_id, user_id)
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create table public.reactions (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('like', 'love', 'insightful', 'funny')),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index sessions_created_at_idx on public.sessions (created_at desc);
create index sessions_title_trgm_idx on public.sessions using gin (title extensions.gin_trgm_ops);
create index sessions_author_trgm_idx on public.sessions using gin (author extensions.gin_trgm_ops);
create index chapters_session_position_idx on public.chapters (session_id, position);
create index memberships_user_idx on public.memberships (user_id);
create index comments_session_created_idx on public.comments (session_id, created_at);
create index reactions_comment_idx on public.reactions (comment_id);

create or replace function public.create_profile_for_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare candidate text;
begin
  candidate := coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, 'reader'), '@', 1));
  candidate := left(trim(candidate), 40);
  if char_length(trim(candidate)) < 2 then candidate := 'Reader'; end if;
  insert into public.profiles (id, display_name) values (new.id, candidate)
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created_profile after insert on auth.users for each row execute function public.create_profile_for_auth_user();

create or replace function public.validate_membership_chapter()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.current_chapter_id is not null and not exists (
    select 1 from public.chapters c where c.id = new.current_chapter_id and c.session_id = new.session_id
  ) then raise exception 'Current chapter must belong to this session'; end if;
  return new;
end;
$$;
create trigger memberships_validate_chapter before insert or update of current_chapter_id, session_id on public.memberships for each row execute function public.validate_membership_chapter();

create or replace function public.limit_session_chapters()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.session_id::text, 0));
  if (select count(*) from public.chapters c where c.session_id = new.session_id) >= 100 then raise exception 'A session can have at most 100 chapters'; end if;
  return new;
end;
$$;
create trigger chapters_limit_count before insert on public.chapters for each row execute function public.limit_session_chapters();

create or replace function public.touch_comment_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger comments_touch_updated_at before update of body on public.comments for each row execute function public.touch_comment_updated_at();

create or replace function public.create_session(title text, author text, chapter_titles text[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare new_session_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to create a reading session'; end if;
  if char_length(trim(title)) not between 1 and 200 then raise exception 'Title must be 1 to 200 characters'; end if;
  if char_length(trim(author)) not between 1 and 200 then raise exception 'Author must be 1 to 200 characters'; end if;
  if chapter_titles is null or cardinality(chapter_titles) not between 1 and 100 then raise exception 'Add between 1 and 100 chapters'; end if;
  if exists (select 1 from unnest(chapter_titles) as item where char_length(trim(item)) not between 1 and 120) then raise exception 'Each chapter title must be 1 to 120 characters'; end if;
  insert into public.sessions (creator_id, title, author) values (auth.uid(), trim(title), trim(author)) returning id into new_session_id;
  insert into public.chapters (session_id, title, position)
    select new_session_id, trim(item), ordinality::integer from unnest(chapter_titles) with ordinality as rows(item, ordinality);
  insert into public.memberships (session_id, user_id) values (new_session_id, auth.uid());
  return new_session_id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.chapters enable row level security;
alter table public.memberships enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;

create policy "signed-in members can read profiles" on public.profiles for select to authenticated using (true);
create policy "members can update their profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "signed-in members can read sessions" on public.sessions for select to authenticated using (true);
create policy "members can create their sessions" on public.sessions for insert to authenticated with check (creator_id = auth.uid());
create policy "creators can update their sessions" on public.sessions for update to authenticated using (creator_id = auth.uid()) with check (creator_id = auth.uid());
create policy "signed-in members can read chapters" on public.chapters for select to authenticated using (true);
create policy "creators can add chapters" on public.chapters for insert to authenticated with check (exists (select 1 from public.sessions s where s.id = session_id and s.creator_id = auth.uid()));
create policy "creators can update chapters" on public.chapters for update to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.creator_id = auth.uid())) with check (exists (select 1 from public.sessions s where s.id = session_id and s.creator_id = auth.uid()));
create policy "creators can delete chapters" on public.chapters for delete to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.creator_id = auth.uid()));
create policy "signed-in members can read memberships" on public.memberships for select to authenticated using (true);
create policy "members can join sessions" on public.memberships for insert to authenticated with check (user_id = auth.uid() and current_chapter_id is null);
create policy "members can update their progress" on public.memberships for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members can leave sessions" on public.memberships for delete to authenticated using (user_id = auth.uid() and exists (select 1 from public.sessions s where s.id = session_id and s.creator_id is distinct from auth.uid()));
create policy "signed-in members can read comments" on public.comments for select to authenticated using (true);
create policy "joined members can post comments" on public.comments for insert to authenticated with check (author_id = auth.uid() and exists (select 1 from public.memberships m where m.session_id = session_id and m.user_id = auth.uid()));
create policy "authors can update comments" on public.comments for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "authors can delete comments" on public.comments for delete to authenticated using (author_id = auth.uid());
create policy "signed-in members can read reactions" on public.reactions for select to authenticated using (true);
create policy "members can react to others" on public.reactions for insert to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.comments c join public.memberships m on m.session_id = c.session_id
    where c.id = comment_id and c.author_id is distinct from auth.uid() and m.user_id = auth.uid()
  )
);
create policy "members can change their reaction" on public.reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members can remove their reaction" on public.reactions for delete to authenticated using (user_id = auth.uid());

grant select on public.profiles, public.sessions, public.chapters, public.memberships, public.comments, public.reactions to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant insert (creator_id, title, author) on public.sessions to authenticated;
grant update (title, author) on public.sessions to authenticated;
grant insert (session_id, title, position), update (title, position), delete on public.chapters to authenticated;
grant insert (session_id, user_id, current_chapter_id), update (current_chapter_id, progress_updated_at), delete on public.memberships to authenticated;
grant insert (session_id, author_id, body), update (body), delete on public.comments to authenticated;
grant insert (comment_id, user_id, kind), update (kind), delete on public.reactions to authenticated;
grant execute on function public.create_session(text, text, text[]) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.comments;
  alter publication supabase_realtime add table public.reactions;
  alter publication supabase_realtime add table public.memberships;
exception when duplicate_object then null;
end;
$$;
