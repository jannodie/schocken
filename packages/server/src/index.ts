import { chooseAction } from '@schocken/ai';
import { MIN_PLAYERS, PRESETS, playerToAct, RuleError, type Action, type DieIndex, type Rng } from '@schocken/engine';
import { act, closeRecap, openSession, type Session } from '@schocken/session';
import { publicSession } from './view.ts';

export { publicSession };

/** Ruft eine der `srv_`-Funktionen der Datenbank auf. */
export type Call = (fn: string, args: Record<string, unknown>) => Promise<unknown>;

/** Fehler, dessen Text der Spieler sehen darf. */
export class RequestError extends Error {
  override name = 'RequestError';
}

/** Ohne Lebenszeichen spielt der Server nach dieser Zeit weiter. */
export const AWAY_SECONDS = 30;
/** Pause zwischen automatischen Zügen, damit die anderen folgen können. */
export const AUTO_SECONDS = 4;

/** Ohne leicht verwechselbare Zeichen. */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

const text = (value: unknown, max: number, what: string): string => {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean || clean.length > max) throw new RequestError(`${what} braucht 1 bis ${max} Zeichen.`);
  return clean;
};
const uuid = (value: unknown): string => {
  if (typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) return value;
  throw new RequestError('Ungültige Anfrage.');
};
const presetOf = (value: unknown): keyof typeof PRESETS => {
  if (typeof value === 'string' && Object.hasOwn(PRESETS, value)) return value as keyof typeof PRESETS;
  throw new RequestError('Unbekanntes Regelwerk.');
};

/** Übernimmt nur bekannte Felder. Ob der Zug erlaubt ist, entscheidet danach die Engine. */
function parseAction(value: unknown): Action {
  const { type, keep } = (value ?? {}) as { type?: unknown; keep?: unknown };
  switch (type) {
    case 'roll-all': case 'flip': case 'stay': case 'stop': case 'reveal':
      return { type };
    case 'roll': {
      const dice = keep ?? [];
      if (Array.isArray(dice) && dice.length <= 3 && dice.every((i) => i === 0 || i === 1 || i === 2)) {
        return { type, keep: dice as DieIndex[] };
      }
    }
  }
  throw new RequestError('Unbekannter Zug.');
}

interface Loaded {
  readonly version: number;
  readonly state: Session;
  readonly idle: number;
  readonly away: Readonly<Record<string, number>>;
}

/**
 * Bearbeitet eine Anfrage. `user` kommt aus dem geprüften Login, nie aus der
 * Anfrage selbst. Gewürfelt wird nur hier.
 */
export async function handle(body: unknown, user: string, call: Call, rng: Rng): Promise<unknown> {
  const request = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  switch (request.type) {
    case 'create-room': {
      const code = Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[Math.floor(rng() * CODE_CHARS.length)]).join('');
      const room = await call('srv_create_room', {
        p_user: user, p_name: text(request.name, 30, 'Der Raumname'), p_preset: presetOf(request.preset), p_code: code,
      });
      if (!room) throw new RequestError('Du hast schon 20 Räume. Verlasse erst einen davon.');
      return { room };
    }
    case 'join-room': {
      const code = typeof request.code === 'string' ? request.code.trim().toUpperCase() : '';
      const result = (await call('srv_join_room', { p_user: user, p_code: code })) as { room?: string; error?: string };
      if (result.error === 'full') throw new RequestError('Der Raum ist voll.');
      if (result.error) throw new RequestError('Diesen Raum gibt es nicht.');
      return { room: result.room };
    }
    case 'leave-room': {
      const left = await call('srv_leave_room', { p_user: user, p_room: uuid(request.room) });
      if (!left) throw new RequestError('Während einer Partie kannst du den Raum nicht verlassen.');
      return {};
    }
    case 'set-preset': {
      const done = await call('srv_set_preset', { p_user: user, p_room: uuid(request.room), p_preset: presetOf(request.preset) });
      if (!done) throw new RequestError('Nur wer den Raum leitet, kann das Regelwerk ändern.');
      return {};
    }
    case 'start-game': return startGame(uuid(request.room), user, call, rng);
    case 'act': return playerMove(uuid(request.game), request.version, parseAction(request.action), user, call, rng);
    case 'nudge': return automaticMove(uuid(request.game), user, call, rng);
    default: throw new RequestError('Unbekannte Anfrage.');
  }
}

async function startGame(room: string, user: string, call: Call, rng: Rng) {
  const lobby = (await call('srv_lobby', { p_room: room })) as {
    host: string; preset: keyof typeof PRESETS; members: { id: string; name: string }[];
  } | null;
  if (!lobby || lobby.host !== user) throw new RequestError('Nur wer den Raum leitet, kann starten.');
  if (lobby.members.length < MIN_PLAYERS) throw new RequestError('Zum Spielen braucht ihr mindestens zwei Leute.');
  const seats = distinctNames(lobby.members);
  const session = openSession(seats, PRESETS[lobby.preset], rng);
  const game = await call('srv_start_game', {
    p_room: room, p_seats: seats.map((s) => s.id), p_state: session, p_view: publicSession(session),
  });
  if (!game) throw new RequestError('In diesem Raum läuft schon eine Partie.');
  return { game };
}

/** Zwei Jans am Tisch heißen Jan und Jan 2. */
function distinctNames(members: readonly { id: string; name: string }[]) {
  const used = new Set<string>();
  return members.map(({ id, name }) => {
    let unique = name;
    for (let n = 2; used.has(unique.toLowerCase()); n++) unique = `${name} ${n}`;
    used.add(unique.toLowerCase());
    return { id, name: unique };
  });
}

async function load(game: string, user: string, call: Call): Promise<Loaded> {
  const loaded = (await call('srv_load_game', { p_user: user, p_game: game })) as Loaded | null;
  if (!loaded) throw new RequestError('Diese Partie gibt es nicht.');
  // Das Rundenergebnis schließt jeder an seinem Gerät selbst. Für den nächsten Zug ist es vorbei.
  return { ...loaded, state: closeRecap({ ...loaded.state, screen: 'table' }) };
}

async function save(
  game: string, version: number, next: Session, player: string, automatic: boolean, actions: Action[], call: Call,
) {
  const view = publicSession(next);
  const saved = await call('srv_save_move', {
    p_game: game, p_version: version, p_state: next, p_view: view,
    p_player: player, p_automatic: automatic, p_actions: actions, p_loser: next.game.loser,
  });
  return saved ? { version: version + 1, view } : null;
}

async function playerMove(game: string, version: unknown, action: Action, user: string, call: Call, rng: Rng) {
  const loaded = await load(game, user, call);
  if (loaded.version !== version) throw new RequestError('Der Tisch ist schon weiter.');
  if (playerToAct(loaded.state.game) !== user) throw new RequestError('Du bist nicht am Zug.');
  let next: Session;
  try {
    next = act(loaded.state, action, rng);
  } catch (error) {
    if (error instanceof RuleError) throw new RequestError(error.message);
    throw error;
  }
  const saved = await save(game, loaded.version, next, user, false, [action], call);
  if (!saved) throw new RequestError('Der Tisch ist schon weiter.');
  return saved;
}

/** Zieht für einen abwesenden Spieler, bis der nächste dran ist. Ob er weg ist, entscheidet nur die Datenbankuhr. */
async function automaticMove(game: string, user: string, call: Call, rng: Rng) {
  const { version, state, idle, away } = await load(game, user, call);
  const player = playerToAct(state.game);
  if (player === null || (away[player] ?? Infinity) < AWAY_SECONDS || idle < AUTO_SECONDS) return { moved: false };
  let next = state;
  const actions: Action[] = [];
  do {
    const action = chooseAction(next.game, 'mittel', rng);
    actions.push(action);
    next = act(next, action, rng);
  } while (next.recap === null && playerToAct(next.game) === player && next.game.half.round.phase === state.game.half.round.phase);
  return { moved: (await save(game, version, next, player, true, actions, call)) !== null };
}
