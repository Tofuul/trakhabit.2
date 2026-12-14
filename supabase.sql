-- Habitudes : tables, sécurité et pseudos. À coller en une seule fois dans Supabase > SQL Editor.

create table if not exists public.hab_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  pseudo text not null,
  created_at timestamptz default now()
);
create unique index if not exists hab_profiles_pseudo_key on public.hab_profiles (lower(pseudo));

create table if not exists public.hab_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz default now()
);

create table if not exists public.hab_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz default now()
);

create table if not exists public.hab_friends (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz default now(),
  unique (user_id, friend_id),
  check (user_id <> friend_id)
);

alter table public.hab_profiles enable row level security;
alter table public.hab_data enable row level security;
alter table public.hab_stats enable row level security;
alter table public.hab_friends enable row level security;

-- Profils : visibles par les gens connectés (pour chercher un pseudo), modifiables par leur propriétaire
create policy "profils visibles" on public.hab_profiles for select to authenticated using (true);
create policy "profil modifiable" on public.hab_profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Données : strictement privées
create policy "data privee" on public.hab_data for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Statistiques : à toi, et visibles par tes amis acceptés
create policy "stats privees" on public.hab_stats for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "stats des amis" on public.hab_stats for select to authenticated using (
  exists (
    select 1 from public.hab_friends f
    where f.status = 'accepted'
      and ((f.user_id = auth.uid() and f.friend_id = hab_stats.user_id)
        or (f.friend_id = auth.uid() and f.user_id = hab_stats.user_id))
  )
);

-- Amis
create policy "amis visibles" on public.hab_friends for select to authenticated
  using (auth.uid() in (user_id, friend_id));
create policy "amis demande" on public.hab_friends for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');
create policy "amis accepter" on public.hab_friends for update to authenticated
  using (friend_id = auth.uid()) with check (friend_id = auth.uid());
create policy "amis supprimer" on public.hab_friends for delete to authenticated
  using (auth.uid() in (user_id, friend_id));
revoke update on public.hab_friends from authenticated;
grant update (status) on public.hab_friends to authenticated;

-- Création automatique du profil (pseudo) à l'inscription
create or replace function public.hab_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.hab_profiles (id, pseudo)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'pseudo'), ''), 'user' || substr(new.id::text, 1, 6)));
  return new;
end;
$$;

drop trigger if exists hab_on_signup on auth.users;
create trigger hab_on_signup after insert on auth.users
  for each row execute function public.hab_new_user();

-- Vérifier qu'un pseudo est libre avant de créer le compte
create or replace function public.hab_pseudo_free(p text) returns boolean
language sql security definer set search_path = public as $$
  select not exists (select 1 from public.hab_profiles where lower(pseudo) = lower(p));
$$;
grant execute on function public.hab_pseudo_free(text) to anon, authenticated;
