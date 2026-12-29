import { chooseAction } from '@schocken/ai';
import { createRng, playerToAct, tallyState, type Action, type TallyRound } from '@schocken/engine';
import { closeRecap, type Pub, type Session } from '@schocken/session';
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { handle, publicSession, RequestError } from '../src/index.ts';
import { openDatabase } from './db.ts';

let base: Awaited<ReturnType<typeof openDatabase>>;
beforeAll(async () => { base = await openDatabase(); }, 60_000);

interface State {
  id: string; code: string; host: string; preset: string;
  members: { id: string; name: string }[];
  game: { id: string; version: number; status: string; view: Session } | null;
  table: { id: string; name: string; played: number; lost: number }[];
}

/** Ein Raum mit angemeldeten Spielern; der erste leitet ihn. */
let seed = 0;
async function room(names: string[]) {
  const rng = createRng(++seed);
  const users = names.map((): string => randomUUID());
  for (const [i, id] of users.entries()) await base.addUser(id, names[i]!);
  const send = (user: string, body: unknown) => handle(body, user, base.call, rng) as Promise<any>;
  const { room: id } = await send(users[0]!, { type: 'create-room', name: 'Stammtisch', preset: 'standard' });
  const state = async (user = users[0]!) => (await base.rpc('authenticated', user, 'room_state', { p_room: id })) as State;
  const { code } = await state();
  for (const user of users.slice(1)) await send(user, { type: 'join-room', code });
  const start = async () => { await send(users[0]!, { type: 'start-game', room: id }); return (await state()).game!; };
  return { id, code, users, send, state, start, rng };
}
type Room = Awaited<ReturnType<typeof room>>;

const actor = (view: Session) => playerToAct(view.game)!;
const nextAction = (view: Session, rng: () => number): Action => chooseAction(closeRecap(view).game, 'mittel', rng);
async function step({ send, state, rng }: Room) {
  const game = (await state()).game!;
  await send(actor(game.view), { type: 'act', game: game.id, version: game.version, action: nextAction(game.view, rng) });
}
const secret = async (game: string) =>
  (await base.query<{ state: Session }>('service_role', null, 'select state from public.game_secrets where game_id = $1', [game]))[0]!.state;

describe('Online-Partie', () => {
  it('zwei Accounts spielen bis zum Ende, danach stimmt die Raumtabelle', async () => {
    const r = await room(['Anna', 'Ben']);
    const { id } = await r.start();
    let game = (await r.state()).game!;
    for (let i = 0; i < 5000 && game.status === 'running'; i++) {
      // Gezogen wird nur mit dem, was der Spieler selbst sehen darf.
      const player = actor(game.view);
      const mine = (await r.state(player)).game!;
      const reply = await r.send(player, { type: 'act', game: id, version: mine.version, action: nextAction(mine.view, r.rng) });
      game = (await r.state()).game!;
      expect(reply).toEqual({ version: game.version, view: game.view });
    }
    expect(game.status).toBe('finished');
    const { table } = await r.state();
    expect(table.map((t) => t.name).sort()).toEqual(['Anna', 'Ben']);
    expect(table.map((t) => t.played)).toEqual([1, 1]);
    expect(table.find((t) => t.lost === 1)!.id).toBe(game.view.game.loser);
    // Und gleich noch eine.
    expect((await r.start()).id).not.toBe(id);
  }, 60_000);

  it('verdeckte Würfel verlassen den Server erst beim Aufdecken', async () => {
    const r = await room(['Anna', 'Ben', 'Cem']);
    const { id } = await r.start();
    let hidden = 0;
    for (let i = 0; i < 60; i++) {
      const { view, status } = (await r.state()).game!;
      if (status === 'finished') break;
      const full = await secret(id);
      const { round } = view.game.half;
      const open = round.revealed.map((h) => h.player);
      round.turns.forEach((turn, t) => {
        const real = full.game.half.round.turns[t]!;
        const waiting = round.phase === 'throws' && t > round.current;
        if ((!turn.covered && !waiting) || open.includes(round.order[t]!)) { expect(turn).toEqual(real); return; }
        hidden++;
        const last = turn.history.at(-1)!;
        turn.dice!.forEach((die, d) => expect(die).toBe(turn.aside[d] ? real.dice![d] : 1));
        expect(last.dice).toEqual(turn.dice);
      });
      expect(view).toEqual(publicSession(full));
      await step(r);
    }
    expect(hidden).toBeGreaterThan(5);
  }, 60_000);
});

describe('Gefälschte Anfragen', () => {
  it('lehnt fremde, alte, erfundene und regelwidrige Züge ab', async () => {
    const r = await room(['Anna', 'Ben']);
    const { id } = await r.start();
    const { view, version } = (await r.state()).game!;
    const player = actor(view);
    const other = r.users.find((u) => u !== player)!;
    const before = await secret(id);
    const act = (user: string, body: object) => r.send(user, { type: 'act', game: id, version, action: { type: 'roll-all' }, ...body });
    const refuse = (promise: Promise<unknown>, message: RegExp) => expect(promise).rejects.toThrow(message);

    await refuse(act(other, {}), /nicht am Zug/);
    // Wer man ist, steht nur im Login. Behauptungen in der Anfrage zählen nicht.
    await refuse(act(other, { user: player, player, p_player: player }), /nicht am Zug/);
    await refuse(act(player, { version: version + 1 }), /schon weiter/);
    await refuse(act(player, { action: { type: 'reveal' } }), /nicht erlaubt/);
    await refuse(act(player, { action: { type: 'win' } }), /Unbekannter Zug/);
    await refuse(act(player, { action: null }), /Unbekannter Zug/);
    const stranger = randomUUID();
    await base.addUser(stranger, 'Fremd');
    await refuse(act(stranger, {}), /gibt es nicht/);
    await refuse(r.send(stranger, { type: 'nudge', game: id }), /gibt es nicht/);
    for (const body of [null, 'x', {}, { type: 'act', game: "1' or '1'='1" }, { type: 'srv_save_move' }]) {
      await expect(r.send(player, body)).rejects.toBeInstanceOf(RequestError);
    }
    expect(await secret(id)).toEqual(before);

    // Mitgeschickte Würfel ändern nichts: Es würfelt der Server.
    await act(player, { action: { type: 'roll-all', dice: [1, 1, 1] }, dice: [1, 1, 1], state: { game: { loser: other } } });
    const same = await secret(id);
    expect(same.game.half.round.turns.every((t) => t.dice!.join() === '1,1,1')).toBe(false);
    expect(same.game.loser).toBeNull();
    const now = (await r.state()).game!;
    const next = actor(now.view);
    await refuse(r.send(next, { type: 'act', game: id, version: now.version, action: { type: 'roll', keep: [0, 1, 2] } }), /Mindestens ein Würfel/);
    await refuse(r.send(next, { type: 'act', game: id, version: now.version, action: { type: 'roll', keep: [7] } }), /Unbekannter Zug/);
  });

  it('nur einer von zwei gleichzeitigen Zügen zählt', async () => {
    const r = await room(['Anna', 'Ben']);
    const { id } = await r.start();
    const { view, version } = (await r.state()).game!;
    const move = () => r.send(actor(view), { type: 'act', game: id, version, action: { type: 'roll-all' } });
    const results = await Promise.allSettled([move(), move(), move()]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect((await r.state()).game!.version).toBe(version + 1);
  });
});

describe('Datenbankrechte', () => {
  it('Fremde und Nichtangemeldete sehen nichts', async () => {
    const r = await room(['Anna', 'Ben']);
    await r.start();
    await step(r);
    const stranger = randomUUID();
    await base.addUser(stranger, 'Fremd');
    expect(await r.state(stranger)).toBeNull();
    for (const table of ['rooms', 'room_members', 'games', 'moves']) {
      expect(await base.query('authenticated', stranger, `select * from public.${table}`)).toEqual([]);
      expect((await base.query('authenticated', r.users[1]!, `select * from public.${table}`)).length).toBeGreaterThan(0);
    }
    expect(await base.query('authenticated', stranger, 'select name from public.profiles')).toEqual([{ name: 'Fremd' }]);
    for (const table of ['profiles', 'rooms', 'room_members', 'games', 'moves', 'game_secrets', 'presence']) {
      await expect(base.query('anon', null, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
    }
  });

  it('auch Mitspieler können weder schreiben noch verdeckte Würfel lesen', async () => {
    const r = await room(['Anna', 'Ben']);
    const { id } = await r.start();
    const me = r.users[0]!;
    for (const sql of [
      'select * from public.game_secrets', 'select * from public.presence',
      `update public.games set loser = '${r.users[1]}'`, 'delete from public.games', 'delete from public.moves',
      `insert into public.room_members (room_id, user_id) values ('${r.id}', '${me}')`,
      `update public.rooms set host = '${me}'`, `update public.profiles set name = 'x'`,
    ]) await expect(base.query('authenticated', me, sql), sql).rejects.toThrow(/permission denied/);
    await expect(base.rpc('authenticated', me, 'srv_load_game', { p_user: me, p_game: id })).rejects.toThrow(/permission denied/);
  });

  it('kein Server-Aufruf ist für Clients freigegeben, und jede Tabelle hat RLS', async () => {
    const open = await base.db.query<{ name: string }>(`select p.proname as name from pg_proc p
      where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute') order by 1`);
    expect(open.rows.map((x) => x.name)).toEqual(['is_member', 'my_name', 'my_rooms', 'room_state', 'set_name', 'shares_room', 'touch']);
    const anon = await base.db.query(`select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`);
    expect(anon.rows).toEqual([]);
    const bare = await base.db.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
    expect(bare.rows).toEqual([]);
  });
});

describe('Abwesende Spieler', () => {
  const age = (user: string, game: string, away: number, idle: number) => base.db.exec(`
    update public.presence set last_seen = now() - interval '${away} seconds' where user_id = '${user}';
    update public.games set moved_at = now() - interval '${idle} seconds' where id = '${game}';`);

  it('nach 30 Sekunden ohne Lebenszeichen zieht der Server, vorher nicht', async () => {
    const r = await room(['Anna', 'Ben', 'Cem']);
    const { id } = await r.start();
    await step(r);
    const { view, version } = (await r.state()).game!;
    const player = actor(view);
    const other = r.users.find((u) => u !== player)!;
    const nudge = () => r.send(other, { type: 'nudge', game: id });

    await age(player, id, 5, 300); // Denkt lange nach, ist aber da.
    expect(await nudge()).toEqual({ moved: false });
    await age(player, id, 31, 1); // Gerade erst dran.
    expect(await nudge()).toEqual({ moved: false });
    expect((await r.state()).game!.version).toBe(version);

    await age(player, id, 31, 60);
    expect(await nudge()).toEqual({ moved: true });
    const after = (await r.state()).game!;
    expect(after.version).toBe(version + 1);
    const moves = await base.query<{ player: string; automatic: boolean }>('authenticated', other, 'select player, automatic from public.moves where game_id = $1 order by version', [id]);
    expect(moves).toEqual([{ player: expect.any(String), automatic: false }, { player, automatic: true }]);

    // Wer zurückkommt, spielt normal weiter.
    await base.rpc('authenticated', player, 'touch', { p_room: r.id });
    await base.db.exec(`update public.games set moved_at = now() - interval '60 seconds' where id = '${id}'`);
    if (actor(after.view) === player) expect(await nudge()).toEqual({ moved: false });
  });

  it('eine Partie läuft auch dann zu Ende, wenn alle bis auf einen weg sind', async () => {
    const r = await room(['Anna', 'Ben', 'Cem']);
    const { id } = await r.start();
    const me = r.users[0]!;
    for (let i = 0; i < 3000; i++) {
      const game = (await r.state()).game!;
      if (game.status === 'finished') return;
      if (actor(game.view) === me) { await step(r); continue; }
      await base.db.exec(`update public.presence set last_seen = now() - interval '1 hour' where user_id <> '${me}';
        update public.games set moved_at = now() - interval '1 hour' where id = '${id}'`);
      expect(await r.send(me, { type: 'nudge', game: id })).toEqual({ moved: true });
    }
    throw new Error('Partie endet nicht');
  }, 60_000);
});

describe('Räume', () => {
  it('nimmt höchstens zehn auf, Beitreten geht auch doppelt und mit kleinem Code', async () => {
    const r = await room(Array.from({ length: 10 }, (_, i) => `S${i}`));
    expect(r.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(await r.send(r.users[3]!, { type: 'join-room', code: ` ${r.code.toLowerCase()} ` })).toEqual({ room: r.id });
    const extra = randomUUID();
    await base.addUser(extra, 'Elfter');
    await expect(r.send(extra, { type: 'join-room', code: r.code })).rejects.toThrow('voll');
    await expect(r.send(extra, { type: 'join-room', code: 'FALSCH22' })).rejects.toThrow('gibt es nicht');
    expect((await r.state()).members).toHaveLength(10);
  });

  it('nur die Leitung startet und ändert das Regelwerk; allein geht es nicht los', async () => {
    const r = await room(['Jan', 'Jan']);
    await expect(r.send(r.users[1]!, { type: 'start-game', room: r.id })).rejects.toThrow('leitet');
    await expect(r.send(r.users[1]!, { type: 'set-preset', room: r.id, preset: 'auffuellen' })).rejects.toThrow('leitet');
    await expect(r.send(r.users[0]!, { type: 'set-preset', room: r.id, preset: 'constructor' })).rejects.toThrow('Unbekanntes');
    await r.send(r.users[0]!, { type: 'set-preset', room: r.id, preset: 'auffuellen' });
    const { view } = await r.start();
    expect(view.game.config.gapRule).toBe('fill-up');
    expect(Object.values(view.names).sort()).toEqual(['Jan', 'Jan 2']);
    await expect(r.send(r.users[0]!, { type: 'start-game', room: r.id })).rejects.toThrow('läuft schon');
    const alone = await room(['Solo']);
    await expect(alone.start()).rejects.toThrow('mindestens zwei');
  });

  it('Verlassen geht nicht mitten im Spiel, gibt sonst die Leitung weiter und löscht leere Räume', async () => {
    const playing = await room(['Anna', 'Ben']);
    await playing.start();
    await expect(playing.send(playing.users[1]!, { type: 'leave-room', room: playing.id })).rejects.toThrow('Während einer Partie');
    const r = await room(['Anna', 'Ben']);
    await r.send(r.users[0]!, { type: 'leave-room', room: r.id });
    expect((await r.state(r.users[1]!)).host).toBe(r.users[1]);
    await r.send(r.users[1]!, { type: 'leave-room', room: r.id });
    expect((await base.db.query('select 1 from public.rooms where id = $1', [r.id])).rows).toEqual([]);
  });
});

describe('Kneipe', () => {
  const entry = (winner: string, loser: string, hand: TallyRound['hand'], schock: number | null = null): TallyRound =>
    ({ winner, loser, hand, schock, throws: null });
  async function pub(names: string[], guests: string[] = []) {
    const r = await room(names);
    const [host] = r.users as [string];
    const seats = [...r.users.map((member) => ({ member })), ...guests.map((guest) => ({ guest }))];
    const start = () => r.send(host, { type: 'start-pub', room: r.id, seats, starter: 0 });
    await start();
    const now = async (user = host) => (await r.state(user)).game as unknown as { id: string; kind: string; version: number; status: string; view: Pub } | null;
    const write = async (change: unknown, user = host) => {
      const { id, version } = (await now())!;
      return r.send(user, { type: 'pub-round', game: id, version, change });
    };
    const add = (round: TallyRound) => write({ index: null, round, dropped: 0 });
    return { ...r, host, seats, start, now, write, add };
  }

  it('alle sehen nach jeder Runde denselben Stand, am Ende zählt die Partie für die Raumtabelle', async () => {
    const p = await pub(['Anna', 'Ben', 'Cem', 'Dana'], ['Opa']);
    const [a, b, c] = p.users as [string, string, string];
    const opa = (await p.now())!.view.tally.players[4]!;
    for (const round of [entry(a, b, 'schock', 5), entry(opa, b, 'schock-aus'), entry(b, c, 'schock-aus'), entry(b, c, 'schock-aus')]) {
      await p.add(round);
      const seen = await Promise.all(p.users.map((user) => p.now(user)));
      for (const game of seen) expect(game).toEqual(seen[0]);
    }
    expect((await p.now())!).toMatchObject({ kind: 'pub', status: 'finished', version: 4 });
    const { table } = await p.state();
    expect(table).toHaveLength(5);
    expect(table.find((t) => t.lost === 1)!.name).toBe('Cem');
    // Der Gast bleibt in der nächsten Partie derselbe.
    await p.start();
    expect((await p.now())!.view.tally.players[4]).toBe(opa);
  });

  it('die Leitung korrigiert, auch nach dem Ende, und verliert dabei nichts unbemerkt', async () => {
    const p = await pub(['Anna', 'Ben', 'Cem']);
    const [a, b, c] = p.users as [string, string, string];
    for (const round of [entry(a, b, 'schock-aus'), entry(a, c, 'schock-aus'), entry(b, c, 'schock-aus')]) await p.add(round);
    expect((await p.now())!.status).toBe('finished');
    // Verliert Ben auch die 2. Halbzeit, fällt das Finale weg. Das muss man bestätigen.
    const change = { index: 1, round: entry(a, b, 'schock-aus'), dropped: 0 };
    await expect(p.write(change)).rejects.toThrow('Spätere Runden');
    await p.write({ ...change, dropped: 1 });
    expect((await p.state()).table.find((t) => t.lost === 1)!.name).toBe('Ben');
    await p.write({ index: 1, round: null, dropped: 0 });
    expect((await p.now())!.status).toBe('running');
    expect((await p.state()).table).toEqual([]);
  });

  it('lehnt fremde, alte und unmögliche Einträge ab', async () => {
    const p = await pub(['Anna', 'Ben']);
    const [a, b] = p.users as [string, string];
    const good = { index: null, round: entry(a, b, 'jule'), dropped: 0 };
    const { id } = (await p.now())!;
    const stranger = (await room(['Zoe'])).users[0]!;
    await expect(p.write(good, b)).rejects.toThrow('leitet');
    await expect(p.write(good, stranger)).rejects.toThrow('gibt es nicht');
    await expect(p.send(a, { type: 'pub-round', game: id, version: 7, change: good })).rejects.toThrow('schon weiter');
    for (const change of [null, undefined, {}, { ...good, round: entry(a, a, 'jule') }, { ...good, round: entry(a, stranger, 'jule') },
      { ...good, round: { ...entry(a, b, 'jule'), hand: 'toString' } }, { index: 5, round: null, dropped: 0 }]) {
      await expect(p.write(change), JSON.stringify(change)).rejects.toThrow(RequestError);
    }
    // Gewürfelte Züge gehen hier nicht, und andersherum auch nicht.
    await expect(p.send(a, { type: 'act', game: id, version: 0, action: { type: 'roll-all' } })).rejects.toThrow('gibt es nicht');
    await expect(p.send(b, { type: 'start-pub', room: p.id, seats: p.seats, starter: 0 })).rejects.toThrow('leitet');
    await expect(p.start()).rejects.toThrow('läuft schon');
    const twice = await Promise.allSettled([p.write(good), p.write(good)]);
    expect(twice.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
    expect((await p.now())!.view.tally.rounds).toHaveLength(1);
  });

  it('prüft die Plätze', async () => {
    const r = await room(['Anna']);
    const [anna] = r.users as [string];
    const start = (seats: unknown, starter: unknown = 0) => r.send(anna, { type: 'start-pub', room: r.id, seats, starter });
    const me = { member: anna };
    for (const [seats, starter] of [[[me], 0], [[me, { guest: ' ' }], 0], [[me, { guest: 'anna' }], 0], [[me, me], 0],
      [[me, { member: randomUUID() }], 0], [[me, { guest: 'Ben' }], 2], [[me, null], 0], ['x', 0]] as const) {
      await expect(start(seats, starter), JSON.stringify(seats)).rejects.toThrow(RequestError);
    }
    await start([me, { guest: 'Ben' }], 1);
    const view = (await r.state()).game!.view as unknown as Pub;
    expect(view.names[view.tally.starter]).toBe('Ben');
  });

  it('nach einem Abbruch ist der Raum wieder frei; geht die Leitung, trägt der Nächste ein', async () => {
    const p = await pub(['Anna', 'Ben']);
    const [a, b] = p.users as [string, string];
    const { id } = (await p.now())!;
    await p.send(a, { type: 'pub-cancel', game: id, version: 0 });
    expect(await p.now()).toBeNull();
    expect((await p.state()).table).toEqual([]);
    await p.start();
    await p.send(a, { type: 'leave-room', room: p.id });
    const game = (await p.now(b))!;
    await p.send(b, { type: 'pub-round', game: game.id, version: 0, change: { index: null, round: entry(b, a, 'jule'), dropped: 0 } });
    expect(tallyState((await p.now(b))!.view.tally).chips.byPlayer[a]).toBe(7);
  });

  it('eine alte Partie lässt sich nicht mehr ändern, sobald eine neue läuft', async () => {
    const p = await pub(['Anna', 'Ben']);
    const [a, b] = p.users as [string, string];
    await p.add(entry(a, b, 'schock-aus'));
    await p.add(entry(a, b, 'schock-aus'));
    const old = (await p.now())!;
    await p.start();
    await expect(p.send(a, { type: 'pub-round', game: old.id, version: old.version, change: { index: 0, round: null, dropped: 0 } }))
      .rejects.toThrow('nicht mehr ändern');
  });
});
