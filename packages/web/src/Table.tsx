import {
  canFlip, canRoll, canStay, canStop, playerToAct, recognizeHand, visibleDice,
  type Action, type DieIndex, type PlayerId, type Round, type Turn,
} from '@schocken/engine';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Coin, Cup, DieFace, HalfChip } from './Dice.tsx';
import { ChipRain, HandBurst, JumpText } from './Effects.tsx';
import { layout, Seats, seatSide } from './Seats.tsx';
import { botToAct, type Session } from './session.ts';
import { StopCall, STOP_MS } from './StopCall.tsx';
import type { Reward } from './wallet.ts';
import { Gear } from './Gear.tsx';
import { useTableSounds } from './audio/useSounds.ts';
import { useGlide } from './useGlide.ts';
import { useHsMode } from './settings.ts';
import { chipText, handName, handWorth, recapText, STAGE_NAME, throwCount } from './text.ts';

/** So lange bleibt ein Spieler nach seinem letzten Wurf bzw. dem Aufdecken in der Mitte. */
const HOLD_THROW_MS = 1200;
const HOLD_REVEAL_MS = 1700;
/** Bedenkzeit des Computers je Schritt, damit man ihm zusehen kann. Länger als der Schutz vor Doppeltippen. */
const BOT_MS = 1100;

interface Props {
  session: Session;
  /** Wer auf dieses Gerät schaut. Ohne Angabe teilen sich alle ein Gerät. */
  viewer?: PlayerId;
  /** Hält den Computer an, z. B. solange das Menü offen ist. */
  paused?: boolean;
  /** Lässt den Computer seinen nächsten Schritt machen. */
  onBot?: () => void;
  onAct: (action: Action) => void;
  onToggle: (die: DieIndex) => void;
  onCloseRecap: () => void;
  onMenu: () => void;
  onNewSetup?: () => void;
  /** Der eigene Zug ist unterwegs zum Server. */
  busy?: boolean;
  notice?: string;
  /** Knopf nach dem Spielende, sonst „Nochmal spielen“. */
  endLabel?: string;
  /** Münzen für die beendete Partie. */
  reward?: Reward | null;
}

/** Spieler in der Tischmitte. Er bleibt kurz stehen, bevor der nächste herangeholt wird. */
function useSpotlight(next: PlayerId | null, holdMs: number) {
  const [shown, setShown] = useState(next);
  const current = shown ?? next;
  useEffect(() => {
    if (shown === next) return;
    const timer = setTimeout(() => setShown(next), shown === null ? 0 : holdMs);
    return () => clearTimeout(timer);
  }, [shown, next, holdMs]);
  return { shown: current, holding: current !== next, skip: () => setShown(next) };
}

/** Der Wurfstop-Auftritt läuft einmal je Ereignis, nicht erneut nach dem Neuladen. */
function useStopCall(event: Session['event']) {
  const [seen, setSeen] = useState(event);
  const calling = event?.type === 'stopped' && event !== seen ? event : null;
  useEffect(() => {
    if (!calling) return;
    const timer = setTimeout(() => setSeen(calling), STOP_MS);
    return () => clearTimeout(timer);
  }, [calling]);
  return { calling, end: () => setSeen(event) };
}

const HOLD_MS = { rolled: HOLD_THROW_MS, revealed: HOLD_REVEAL_MS, stopped: STOP_MS };

export function Table(props: Props) {
  const { session, viewer, onMenu } = props;
  useHsMode();
  const { game, names, recap, event } = session;
  const next = recap ? null : playerToAct(game);
  const { shown, holding, skip } = useSpotlight(next, HOLD_MS[event?.type ?? 'rolled']);
  const { calling, end } = useStopCall(event);

  const bot = botToAct(session);
  const thinking = bot && !holding && !calling && !props.paused;
  const botMove = useRef(props.onBot);
  useEffect(() => { botMove.current = props.onBot; });
  useEffect(() => {
    if (!thinking) return;
    const timer = setTimeout(() => botMove.current?.(), BOT_MS);
    return () => clearTimeout(timer);
  }, [thinking, session]);

  // Beim Ende eines Abschnitts steht die Engine schon im nächsten.
  const half = recap?.stageLoser ? game.finished.at(-1)! : game.half;
  const { players } = half;
  const round = recap?.round ?? half.round;
  const result = recap && !holding ? recap.result : null;
  const chips = recap ? (result ? recap.chips : recap.chipsBefore) : half.chips;
  const open = recap ? round.order : round.revealed.map((r) => r.player);
  const mine = !holding && !bot && (viewer === undefined || viewer === shown);

  const ring = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const from = ring.current?.querySelector(`[data-player="${shown}"]`)?.getBoundingClientRect();
    const to = stage.current?.getBoundingClientRect();
    if (!from || !to || !stage.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = from.x + from.width / 2 - to.x - to.width / 2;
    const y = from.y + from.height / 2 - to.y - to.height / 2;
    const zoom = stage.current.animate(
      [{ transform: `translate(${x}px, ${y}px) scale(0.3)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }],
      { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
    return () => zoom.cancel();
  }, [shown]);

  const { side, top } = layout(players.length);
  const ringStyle = { '--rows': side, '--top': top > 0 ? 'var(--seat-h)' : '0px' } as CSSProperties;

  let content: ReactNode;
  let actions: ReactNode;
  if (recap && !holding) {
    ({ content, actions } = recapParts(props));
  } else if (round.phase === 'first-roll') {
    content = (
      <>
        <Cup className="cup-big" />
        <h2>{names[shown!]} beginnt die Runde</h2>
        <p>Den ersten Wurf machen alle gemeinsam.</p>
      </>
    );
    actions = mine && <button className="primary" onClick={() => props.onAct({ type: 'roll-all' })}>Alle würfeln</button>;
  } else {
    content = <Spotlight {...props} round={round} player={shown!} open={open.includes(shown!)} mine={mine} side={seatSide(players.indexOf(shown!), players.length)} />;
    actions = mine && (round.phase === 'reveal'
      ? <RevealButton {...props} round={round} />
      : <TurnActions {...props} round={round} />);
  }

  // Ergebnisse kommen als Popup über den Tisch, damit sie nicht untergehen.
  const popup = Boolean(recap && !holding);
  useTableSounds(session, popup, Boolean(props.reward));
  const controls = (
    <div className="actions" aria-busy={props.busy} inert={props.busy}>
      {props.notice && <p className="error" role="alert">{props.notice}</p>}
      {actions || <p className="waiting">{waitingText(props, shown, next, holding)}</p>}
    </div>
  );

  return (
    <main className="table">
      <header className="bar">
        <div>
          <h1>{STAGE_NAME[recap?.stage ?? game.stage]}</h1>
          <p>Runde {recap ? half.results.length : half.results.length + 1}</p>
        </div>
        <button className="gear" onClick={onMenu} aria-label="Menü"><Gear /></button>
      </header>
      <div className={`ring${calling || (event?.type === 'revealed' && round.revealed.find((r) => r.player === event.player)?.hand.kind === 'schock-aus') ? ' is-hit' : ''}`} ref={ring} style={ringStyle}>
        <div className="tabletop" />
        <Seats session={session} players={players} round={round} chips={chips} open={open} shown={shown}
          chipsBefore={result ? recap!.chipsBefore : undefined} loser={result?.loser} winner={result?.winner} />
        <p className="pot"><span key={chips.pot} className="chips">{chips.pot}</span> in der Mitte</p>
        {/* Tippen überspringt die kurze Pause vor dem nächsten Spieler. */}
        <section className="stage" ref={stage} aria-live="polite" onClick={holding ? skip : undefined}>
          {!popup && content}
        </section>
      </div>
      {popup ? (
        <>
          <div className="actions" />
          <div className="result">
            <section className="result-card" role="dialog" aria-label="Ergebnis" aria-live="polite">
              {content}
              {controls}
            </section>
          </div>
        </>
      ) : controls}
      {recap?.stageLoser && !holding && <ChipRain />}
      {calling && (
        <StopCall name={names[calling.player]!} throws={turnOf(round, calling.player).throws}
          onSkip={() => { end(); skip(); }} />
      )}
    </main>
  );
}

function waitingText({ session }: Props, shown: PlayerId | null, next: PlayerId | null, holding: boolean): string {
  if (!holding) return `${session.names[shown!]} ist am Zug`;
  return next ? `Gleich dran: ${session.names[next]}` : 'Gleich steht das Ergebnis fest';
}

type PartProps = Props & { round: Round };
const turnOf = (round: Round, player: PlayerId): Turn => round.turns[round.order.indexOf(player)]!;

/** Der herangeholte Spieler: seine bisherigen Würfe, die Würfel jetzt und seine Auswahl. */
function Spotlight({ session, round, player, open, mine, side, onToggle }: PartProps & {
  player: PlayerId; open: boolean; mine: boolean; side: 'left' | 'right';
}) {
  const glide = useGlide(player);
  const turn = turnOf(round, player);
  const dice = visibleDice(turn, open);
  const hidden = dice.filter((d) => d === null).length;
  const acting = !turn.done && round.phase === 'throws';
  const keep = acting ? session.keep : [];
  const event = session.event?.player === player && session.event.type !== 'stopped' ? session.event.type : null;
  const hand = hidden === 0 && turn.mustReroll === null ? recognizeHand(turn.dice!, turn.direct) : null;
  // Den jüngsten Wurf zeigen die großen Würfel, außer nach dem Umdrehen: Dann sieht man hier noch die Sechsen.
  const earlier = turn.history.slice(0, turn.mustReroll === null ? -1 : undefined);
  const open3 = ([0, 1, 2] as const).filter((i) => dice[i] != null);
  const thrown = open3.filter((i) => !turn.aside[i]);
  const parked = open3.filter((i) => turn.aside[i]);

  const slot = (i: 0 | 1 | 2, place: number, group: readonly number[]) => {
    const value = dice[i]!;
    const locked = turn.aside[i];
    const forced = turn.mustReroll === i;
    const kept = keep.includes(i);
    const face = <DieFace key={locked ? 'fest' : turn.throws} value={value} />;
    // Die Lage stammt aus dem Wurf, in dem der Würfel gefallen ist, und bleibt beim Beiseitelegen.
    let last = turn.history.length - 1;
    while (last > 0 && turn.history[last]!.aside[i]) last--;
    const lie = lying(`${player} ${last + 1} ${i} ${turn.history[last]!.dice.join('')}`, (group.length - 1) / 2 - place);
    const className = `die-slot${acting && (locked || kept) ? ' is-kept' : ''}${locked ? ' was-aside' : ''}`;
    if (!acting) return <div key={i} data-die={i} className={className} style={lie}>{face}</div>;
    const label = locked ? 'liegt fest' : forced ? 'muss neu' : kept ? 'beiseite' : 'nochmal';
    return mine ? (
      <button key={i} data-die={i} className={className} style={lie} disabled={locked || forced} aria-pressed={locked || kept} onClick={() => onToggle(i)}>
        {face}<span key={`text-${turn.throws}`}>{label}</span>
      </button>
    ) : <div key={i} data-die={i} className={className} style={lie}>{face}<span key={`text-${turn.throws}`}>{label}</span></div>;
  };

  return (
    <>
      <h2>{session.game.halfChipHolder === player && <HalfChip />}{session.names[player]}</h2>
      <p>{acting ? `${turn.throws}. von ${turn.maxThrows} Würfen` : !open && turn.done ? `Steht nach ${turn.throws === 1 ? '1 Wurf' : `${turn.throws} Würfen`}` : throwCount(turn.throws)}</p>
      {earlier.length > 0 && (
        <ol className="history" aria-label="Bisherige Würfe">
          {earlier.map((past, n) => {
            const after = turn.history[n + 1]?.aside ?? turn.aside;
            return (
              <li key={n}>
                <span>{n + 1}. Wurf</span>
                {past.dice.map((d, i) => (
                  <span key={i} className={after[i] ? 'was-kept' : 'was-rolled'}>
                    <DieFace value={d} />
                    <span className="sr">{after[i] ? 'beiseite' : 'neu gewürfelt'}</span>
                  </span>
                ))}
              </li>
            );
          })}
        </ol>
      )}
      <div ref={glide} className={`dice is-${side}${event ? ` just-${event}` : ''}${parked.length ? ' has-parked' : ''}`} role="group" aria-label={`Würfel von ${session.names[player]}`}
        style={{ '--free': Math.max(3 - parked.length, 1.5), '--held': parked.length } as CSSProperties}>
        <div className="rolling">
          {thrown.map(slot)}
          {hidden > 0
            ? <Cup className="cup-big" label={hidden === 1 ? '1 verdeckter Würfel' : `${hidden} verdeckte Würfel`} />
            : event && <Cup key={`${event}-${turn.throws}`} className="cup-big cup-over" />}
          {hand && event && <HandBurst key={`burst-${event}-${turn.throws}`} hand={hand} />}
        </div>
        {parked.length > 0 && <div className="parked">{parked.map(slot)}</div>}
      </div>
      {hand && <p className="hand"><strong className={`is-${hand.kind}`}>{hand.kind === 'hausnummer' ? handName(hand) : <JumpText>{handName(hand)}</JumpText>}</strong><span>{handWorth(hand, session.game.config, session.game.stage)}</span></p>}
      {hidden > 0 && <p>{turn.throws}. Wurf verdeckt</p>}
      {turn.mustReroll !== null && <p>Umgedreht. Die übrige Sechs muss neu gewürfelt werden.</p>}
      {mine && acting && turn.throws === 1 && keep.length === 0 && turn.mustReroll === null && <p>Tippe Würfel an, um sie beiseitezulegen.</p>}
      {acting && turn.throws + 1 === turn.maxThrows && <p className="hint">Der nächste Wurf bleibt verdeckt.</p>}
      {round.phase === 'reveal' && !holdsOwnHand(round, player) && <HandList session={session} hands={round.revealed} />}
    </>
  );
}

/**
 * Wie ein Würfel liegen bleibt: schief und etwas verrutscht. Nur Schmuck, aus Wurf und Platz
 * berechnet, damit er beim Neuzeichnen nicht weiterrollt. `from` ist der Weg vom Becher in Würfelbreiten.
 */
function lying(seed: string, from: number): CSSProperties {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const pick = (shift: number, span: number) => ((h >>> shift) % (2 * span + 1)) - span;
  return { '--dr': `${pick(0, 22)}deg`, '--dx': `${pick(8, 3)}px`, '--dy': `${pick(16, 5)}px`, '--from': `${from * 100}%` } as CSSProperties;
}

/** Der erste Spieler der Aufdeckrunde hat noch nichts, womit man vergleichen könnte. */
const holdsOwnHand = (round: Round, player: PlayerId) =>
  round.revealed.every((r) => r.player === player);

/** Mit `round` stehen auch die Würfel dabei. */
function HandList({ session, hands, round }: { session: Session; hands: Round['revealed']; round?: Round }) {
  return (
    <ol className="hands" aria-label="Aufgedeckt">
      {hands.map(({ player, hand, throws }, i) => (
        <li key={player} style={{ '--i': i } as CSSProperties}>
          <span className="name">{session.names[player]}</span>
          {round && (
            <span className="mini-dice" aria-hidden="true">
              {turnOf(round, player).dice!.map((d, j) => <DieFace key={j} value={d} />)}
            </span>
          )}
          <span>{handName(hand)}</span>
          <span className="sr">{throwCount(throws)}</span>
        </li>
      ))}
    </ol>
  );
}

function RevealButton({ session, round, onAct }: PartProps) {
  const player = round.order[round.current]!;
  return (
    <button className="primary" onClick={() => onAct({ type: 'reveal' })}>
      {session.names[player]} deckt auf
    </button>
  );
}

function TurnActions({ session, round, onAct }: PartProps) {
  const turn = round.turns[round.current]!;
  const { keep, game } = session;
  const stops = canStop(round, game.config);
  const rolling = 3 - turn.aside.filter(Boolean).length - keep.length;
  return (
    <>
      {/* Würfeln bleibt unten, wo auch „Alle würfeln“ sitzt: Zu schnelles Doppeltippen lässt so nichts stehen. */}
      <div className="pair">
        <button className={stops ? 'stop' : 'stay'} disabled={!canStay(turn)} onClick={() => onAct({ type: 'stay' })}>
          Stehen lassen{stops && <small>Wurfstop: alle höchstens {throwCount(turn.throws)}</small>}
        </button>
      </div>
      <div className="pair">
        {/* Wer eine Sechs zum Beiseitelegen antippt, will sie behalten. */}
        {canFlip(turn) && !keep.some((i) => turn.dice![i] === 6) && <button className="flip" onClick={() => onAct({ type: 'flip' })}>Sechsen umdrehen</button>}
        <button className="primary" disabled={!canRoll(turn) || rolling === 0} onClick={() => onAct({ type: 'roll', keep })}>
          {rolling === 0 ? 'Alle Würfel liegen beiseite' : rolling === 1 ? '1 Würfel würfeln' : `${rolling} Würfel würfeln`}
        </button>
      </div>
    </>
  );
}

function recapParts({ session, onCloseRecap, onNewSetup, endLabel, reward }: Props) {
  const recap = session.recap!;
  const text = recapText(session, recap);
  const { loser, schockAus } = recap.result;
  const gained = (recap.chips.byPlayer[loser] ?? 0) - (recap.chipsBefore.byPlayer[loser] ?? 0);
  return {
    content: (
      <>
        <h2>{text.title}</h2>
        {schockAus && <p className="shout">Schock aus!</p>}
        {gained > 0 && (
          <div className="haul" aria-hidden="true">
            <strong>+{gained}</strong>
            <span className="chip-stack">
              {Array.from({ length: Math.min(gained, 8) }, (_, i) => <span key={i} className="chips" style={{ '--i': i } as CSSProperties} />)}
            </span>
          </div>
        )}
        {/* Sichtbar reichen Überschrift und Zahl, die Sätze bleiben für Vorleseprogramme. */}
        <p className="sr">{chipText(recap, session.names)} {text.next}</p>
        {session.game.loser && reward && <p className="reward"><Coin /><strong>+{reward.coins} Münzen</strong> {reward.reason}</p>}
        <HandList session={session} hands={recap.result.ranking} round={recap.round} />
      </>
    ),
    actions: (
      <>
        <button className="primary" onClick={onCloseRecap}>{(session.game.loser && endLabel) || text.button}</button>
        {session.game.loser && onNewSetup && <button onClick={onNewSetup}>Spieler ändern</button>}
      </>
    ),
  };
}
