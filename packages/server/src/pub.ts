import { MAX_PLAYERS, MIN_PLAYERS, PRESETS, RuleError, tallyState, type HandKind, type TallyRound } from '@schocken/engine';
import { changePub, openPub, type Pub, type PubChange } from '@schocken/session';
import { RequestError, text, uuid, type Call, type Lobby } from './request.ts';

/** Gäste ohne Account. Gleicher Raum und gleicher Name ergeben dieselbe Kennung, damit die Raumtabelle sie wiedererkennt. */
async function guestId(room: string, name: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${room}:${name.toLowerCase()}`)));
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** `seats` steht in Sitzreihenfolge: Mitglieder mit ihrer Kennung, Gäste nur mit Namen. */
export async function startPub(room: string, seats: unknown, starter: unknown, lobby: Lobby, call: Call) {
  if (!Array.isArray(seats) || seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new RequestError(`Am Tisch sitzen ${MIN_PLAYERS} bis ${MAX_PLAYERS} Leute.`);
  }
  const players: { id: string; name: string }[] = [];
  for (const seat of seats as ({ member?: unknown; guest?: unknown } | null)[]) {
    if (seat?.member !== undefined) {
      const member = lobby.members.find((m) => m.id === seat.member);
      if (!member) throw new RequestError('Jemand hat den Raum inzwischen verlassen.');
      players.push({ id: member.id, name: member.name });
    } else {
      const name = text(seat?.guest, 16, 'Ein Name');
      players.push({ id: await guestId(room, name), name });
    }
  }
  if (new Set(players.map((p) => p.name.toLowerCase())).size !== players.length) {
    throw new RequestError('Jeder Name darf nur einmal vorkommen.');
  }
  const first = players[Number.isInteger(starter) ? (starter as number) : -1];
  if (!first) throw new RequestError('Wer beginnt, muss mitspielen.');
  const game = await call('srv_start_pub', {
    p_room: room, p_seats: players.map((p) => p.id), p_view: openPub(players, first.id, PRESETS[lobby.preset]),
  });
  if (!game) throw new RequestError('In diesem Raum läuft schon eine Partie.');
  return { game };
}

/** Übernimmt nur bekannte Felder. Ob die Runde möglich ist, entscheidet danach die Engine. */
function parseChange(value: unknown): PubChange {
  const { index, round, dropped } = (value ?? {}) as Record<string, unknown>;
  const { winner, loser, hand, schock, throws } = (round ?? {}) as Record<string, unknown>;
  const number = (n: unknown) => (typeof n === 'number' ? n : null);
  const parsed: TallyRound = {
    winner: String(winner), loser: String(loser), hand: String(hand) as HandKind, schock: number(schock), throws: number(throws),
  };
  return { index: number(index), round: round ? parsed : null, dropped: number(dropped) ?? 0 };
}

/** Trägt eine Runde ein, ändert oder streicht sie. Mit `change` null wird die Partie abgebrochen. */
export async function savePub(gameId: unknown, version: unknown, change: unknown, user: string, call: Call) {
  const game = uuid(gameId);
  const loaded = (await call('srv_load_pub', { p_user: user, p_game: game })) as { version: number; view: Pub; leads: boolean } | null;
  if (!loaded) throw new RequestError('Diese Partie gibt es nicht.');
  if (!loaded.leads) throw new RequestError('Nur wer den Raum leitet, kann eintragen.');
  if (loaded.version !== version) throw new RequestError('Der Stand ist schon weiter. Prüf ihn und trag dann neu ein.');
  let view = loaded.view;
  const parsed = change === null ? null : parseChange(change);
  try {
    if (parsed) view = changePub(view, parsed);
  } catch (error) {
    if (error instanceof RuleError) throw new RequestError(error.message);
    throw error;
  }
  const { loser } = tallyState(view.tally);
  const saved = await call('srv_save_pub', {
    p_game: game, p_version: loaded.version, p_view: view, p_player: user, p_actions: parsed ? [parsed] : [],
    p_status: parsed === null ? 'cancelled' : loser === null ? 'running' : 'finished', p_loser: parsed === null ? null : loser,
  });
  if (!saved) throw new RequestError('Diese Partie lässt sich nicht mehr ändern.');
  return { version: loaded.version + 1, view };
}
