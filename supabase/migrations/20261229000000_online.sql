-- Online-Räume. Grundsatz: Clients lesen nur, was ihr Raum betrifft, und schreiben
-- nie direkt. Alle Spielzüge laufen über die Edge Function `play` (service_role).

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 16)
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  host uuid references public.profiles (id) on delete set null,
  preset text not null check (preset in ('standard', 'auffuellen')),
  created_at timestamptz not null default now()
);

create table public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);
create index room_members_user on public.room_members (user_id);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  seats uuid[] not null,
  status text not null default 'running' check (status in ('running', 'finished')),
  version int not null default 0,
  -- Was alle sehen dürfen. Verdeckte Würfel stehen hier nicht.
  view jsonb not null,
  loser uuid,
  created_at timestamptz not null default clock_timestamp(),
  moved_at timestamptz not null default now()
);
create unique index one_running_game on public.games (room_id) where status = 'running';
create index games_room on public.games (room_id, created_at desc);

-- Vollständiger Spielstand mit verdeckten Würfeln. Ohne Rechte und ohne Policy: nur der Server.
create table public.game_secrets (
  game_id uuid primary key references public.games (id) on delete cascade,
  state jsonb not null
);

create table public.moves (
  game_id uuid not null references public.games (id) on delete cascade,
  version int not null,
  player uuid not null,
  -- true: Der Server hat für einen abwesenden Spieler gezogen.
  automatic boolean not null,
  actions jsonb not null,
  created_at timestamptz not null default now(),
  primary key (game_id, version)
);

-- Eigene Tabelle, damit die regelmäßigen Lebenszeichen keine Echtzeit-Meldungen auslösen.
create table public.presence (
  room_id uuid not null,
  user_id uuid not null,
  last_seen timestamptz not null default now(),
  primary key (room_id, user_id),
  foreign key (room_id, user_id) references public.room_members (room_id, user_id) on delete cascade
);

-- Zugriff ---------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.games enable row level security;
alter table public.game_secrets enable row level security;
alter table public.moves enable row level security;
alter table public.presence enable row level security;

revoke all on public.profiles, public.rooms, public.room_members, public.games,
  public.game_secrets, public.moves, public.presence from public, anon, authenticated;
grant select on public.profiles, public.rooms, public.room_members, public.games, public.moves to authenticated;

-- security definer, weil eine Policy auf room_members sich sonst selbst aufrufen würde.
create function public.is_member(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_members where room_id = p_room and user_id = (select auth.uid()));
$$;

create function public.shares_room(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_members a join public.room_members b using (room_id)
    where a.user_id = (select auth.uid()) and b.user_id = p_user
  );
$$;

create policy "eigenes Profil und Mitspieler" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_room(id));
create policy "eigene Räume" on public.rooms for select to authenticated using (public.is_member(id));
create policy "Mitglieder eigener Räume" on public.room_members for select to authenticated using (public.is_member(room_id));
create policy "Spiele eigener Räume" on public.games for select to authenticated using (public.is_member(room_id));
create policy "Züge eigener Räume" on public.moves for select to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and public.is_member(g.room_id)));

-- Für angemeldete Spieler -------------------------------------------------

create function public.my_name() returns text
language sql stable security invoker set search_path = '' as $$
  select name from public.profiles where id = (select auth.uid());
$$;

create function public.set_name(p_name text) returns void
language sql security definer set search_path = '' as $$
  insert into public.profiles (id, name) values ((select auth.uid()), btrim(p_name))
  on conflict (id) do update set name = excluded.name;
$$;

create function public.my_rooms() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'name', r.name,
    'members', (select count(*) from public.room_members m where m.room_id = r.id),
    'running', exists (select 1 from public.games g where g.room_id = r.id and g.status = 'running')
  ) order by r.created_at desc), '[]')
  from public.rooms r;
$$;

-- Alles, was der Raum gerade zeigt. Läuft mit den Rechten des Aufrufers: Fremde bekommen null.
create function public.room_state(p_room uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'code', r.code, 'host', r.host, 'preset', r.preset,
    'members', (
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by m.joined_at)
      from public.room_members m join public.profiles p on p.id = m.user_id where m.room_id = r.id
    ),
    'game', (
      select jsonb_build_object('id', g.id, 'version', g.version, 'status', g.status, 'view', g.view)
      from public.games g where g.room_id = r.id order by g.created_at desc limit 1
    ),
    'table', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.seat, 'name', t.name, 'played', t.played, 'lost', t.lost)
        order by t.lost, t.played desc, t.name), '[]')
      from (
        select s.seat, count(*) as played, count(*) filter (where g.loser = s.seat) as lost,
          (array_agg(g.view -> 'names' ->> s.seat::text order by g.created_at desc))[1] as name
        from public.games g cross join lateral unnest(g.seats) as s (seat)
        where g.room_id = r.id and g.status = 'finished' group by s.seat
      ) t
    )
  ) from public.rooms r where r.id = p_room;
$$;

-- Lebenszeichen: Wer 30 Sekunden keins schickt, für den spielt der Server weiter.
create function public.touch(p_room uuid) returns void
language sql security definer set search_path = '' as $$
  update public.presence set last_seen = now() where room_id = p_room and user_id = (select auth.uid());
$$;

-- Nur für den Server --------------------------------------------------------

create function public.srv_create_room(p_user uuid, p_name text, p_preset text, p_code text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_room uuid;
begin
  if (select count(*) from public.rooms where host = p_user) >= 20 then return null; end if;
  insert into public.rooms (name, preset, code, host) values (p_name, p_preset, p_code, p_user) returning id into v_room;
  insert into public.room_members (room_id, user_id) values (v_room, p_user);
  insert into public.presence (room_id, user_id) values (v_room, p_user);
  return v_room;
end $$;

-- Liefert {room} oder {error: 'code' | 'full'}.
create function public.srv_join_room(p_user uuid, p_code text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_room uuid;
begin
  -- Sperrt den Raum, damit nicht zwei gleichzeitig den letzten Platz bekommen.
  select id into v_room from public.rooms where code = p_code for update;
  if v_room is null then return jsonb_build_object('error', 'code'); end if;
  if not exists (select 1 from public.room_members where room_id = v_room and user_id = p_user) then
    if (select count(*) from public.room_members where room_id = v_room) >= 10 then
      return jsonb_build_object('error', 'full');
    end if;
    insert into public.room_members (room_id, user_id) values (v_room, p_user);
    insert into public.presence (room_id, user_id) values (v_room, p_user);
  end if;
  return jsonb_build_object('room', v_room);
end $$;

-- false: Der Spieler sitzt gerade in einer laufenden Partie dieses Raums.
create function public.srv_leave_room(p_user uuid, p_room uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.rooms where id = p_room for update;
  if exists (select 1 from public.games where room_id = p_room and status = 'running' and p_user = any (seats)) then
    return false;
  end if;
  delete from public.room_members where room_id = p_room and user_id = p_user;
  update public.rooms set host = (
    select user_id from public.room_members where room_id = p_room order by joined_at limit 1
  ) where id = p_room and host = p_user;
  delete from public.rooms r where r.id = p_room
    and not exists (select 1 from public.room_members where room_id = p_room);
  return true;
end $$;

create function public.srv_set_preset(p_user uuid, p_room uuid, p_preset text) returns boolean
language sql security invoker set search_path = '' as $$
  with done as (update public.rooms set preset = p_preset where id = p_room and host = p_user returning 1)
  select exists (select 1 from done);
$$;

create function public.srv_lobby(p_room uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('host', r.host, 'preset', r.preset, 'members', (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by m.joined_at), '[]')
    from public.room_members m join public.profiles p on p.id = m.user_id where m.room_id = r.id
  )) from public.rooms r where r.id = p_room;
$$;

-- null: Im Raum läuft schon eine Partie, oder jemand ist inzwischen gegangen.
create function public.srv_start_game(p_room uuid, p_seats uuid[], p_state jsonb, p_view jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_game uuid;
begin
  perform 1 from public.rooms where id = p_room for update;
  if (select count(*) from public.room_members where room_id = p_room and user_id = any (p_seats)) <> cardinality(p_seats) then
    return null;
  end if;
  insert into public.games (room_id, seats, view) values (p_room, p_seats, p_view)
    on conflict do nothing returning id into v_game;
  if v_game is not null then
    insert into public.game_secrets (game_id, state) values (v_game, p_state);
  end if;
  return v_game;
end $$;

create function public.srv_load_game(p_user uuid, p_game uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'room', g.room_id, 'version', g.version, 'state', s.state,
    'idle', extract(epoch from now() - g.moved_at),
    -- Sekunden seit dem letzten Lebenszeichen je Spieler.
    'away', (select coalesce(jsonb_object_agg(p.user_id, extract(epoch from now() - p.last_seen)), '{}')
      from public.presence p where p.room_id = g.room_id)
  )
  from public.games g join public.game_secrets s on s.game_id = g.id
  where g.id = p_game
    and exists (select 1 from public.room_members m where m.room_id = g.room_id and m.user_id = p_user);
$$;

-- Speichert nur, wenn seit dem Laden niemand gezogen hat.
create function public.srv_save_move(
  p_game uuid, p_version int, p_state jsonb, p_view jsonb, p_player uuid, p_automatic boolean, p_actions jsonb, p_loser uuid
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.games set version = version + 1, view = p_view, moved_at = now(), loser = p_loser,
    status = case when p_loser is null then 'running' else 'finished' end
  where id = p_game and version = p_version and status = 'running';
  if not found then return false; end if;
  update public.game_secrets set state = p_state where game_id = p_game;
  insert into public.moves (game_id, version, player, automatic, actions)
    values (p_game, p_version + 1, p_player, p_automatic, p_actions);
  return true;
end $$;

-- Postgres erlaubt neue Funktionen sonst jedem.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_member(uuid), public.shares_room(uuid), public.my_name(), public.set_name(text),
  public.my_rooms(), public.room_state(uuid), public.touch(uuid) to authenticated;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.profiles, public.rooms, public.room_members, public.games,
  public.game_secrets, public.moves, public.presence to service_role;
grant execute on all functions in schema public to service_role;

alter publication supabase_realtime add table public.rooms, public.room_members, public.games;
