-- Kneipen-Tracking: echte Würfel, der Raum teilt nur den Stand. Wer den Raum leitet, trägt ein.

alter table public.games add column kind text not null default 'dice' check (kind in ('dice', 'pub'));
alter table public.games drop constraint games_status_check;
alter table public.games add constraint games_status_check check (status in ('running', 'finished', 'cancelled'));

-- Wie bisher, dazu die Art der Partie. Abgebrochene Partien zählen nicht.
create or replace function public.room_state(p_room uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'code', r.code, 'host', r.host, 'preset', r.preset,
    'members', (
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by m.joined_at)
      from public.room_members m join public.profiles p on p.id = m.user_id where m.room_id = r.id
    ),
    'game', (
      select jsonb_build_object('id', g.id, 'kind', g.kind, 'version', g.version, 'status', g.status, 'view', g.view)
      from public.games g where g.room_id = r.id and g.status <> 'cancelled' order by g.created_at desc limit 1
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

-- In der Kneipe hält niemand den Tisch auf, wenn sein Handy geht. Verlässt die Leitung
-- den Raum, trägt der Nächste weiter ein.
create or replace function public.srv_leave_room(p_user uuid, p_room uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.rooms where id = p_room for update;
  if exists (select 1 from public.games where room_id = p_room and status = 'running' and kind = 'dice' and p_user = any (seats)) then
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

-- null: Im Raum läuft schon eine Partie.
create function public.srv_start_pub(p_room uuid, p_seats uuid[], p_view jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_game uuid;
begin
  perform 1 from public.rooms where id = p_room for update;
  insert into public.games (room_id, seats, view, kind) values (p_room, p_seats, p_view, 'pub')
    on conflict do nothing returning id into v_game;
  return v_game;
end $$;

create function public.srv_load_pub(p_user uuid, p_game uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('version', g.version, 'view', g.view, 'leads', coalesce(r.host = p_user, false))
  from public.games g join public.rooms r on r.id = g.room_id
  where g.id = p_game and g.kind = 'pub'
    and exists (select 1 from public.room_members m where m.room_id = g.room_id and m.user_id = p_user);
$$;

-- Speichert nur, wenn seit dem Laden niemand etwas geändert hat. Auch eine beendete Partie
-- lässt sich korrigieren, solange danach keine neue begonnen hat.
create function public.srv_save_pub(
  p_game uuid, p_version int, p_view jsonb, p_player uuid, p_actions jsonb, p_status text, p_loser uuid
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.rooms where id = (select room_id from public.games where id = p_game) for update;
  update public.games g set version = g.version + 1, view = p_view, moved_at = now(), loser = p_loser, status = p_status
  where g.id = p_game and g.version = p_version and g.kind = 'pub'
    and (g.status = 'running' or (g.status = 'finished' and p_status <> 'cancelled'))
    and not exists (select 1 from public.games n
      where n.room_id = g.room_id and n.created_at > g.created_at and n.status <> 'cancelled');
  if not found then return false; end if;
  insert into public.moves (game_id, version, player, automatic, actions)
    values (p_game, p_version + 1, p_player, false, p_actions);
  return true;
end $$;

revoke execute on function public.srv_start_pub(uuid, uuid[], jsonb), public.srv_load_pub(uuid, uuid),
  public.srv_save_pub(uuid, int, jsonb, uuid, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.srv_start_pub(uuid, uuid[], jsonb), public.srv_load_pub(uuid, uuid),
  public.srv_save_pub(uuid, int, jsonb, uuid, jsonb, text, uuid) to service_role;
