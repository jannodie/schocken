import { canStay, canStop, compareHands, createRng, currentTurn, playerToAct, rankHands, recognizeHand, type Action, type Rng } from '@schocken/engine';
import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { openHand, RANKS } from '../src/Menu.tsx';
import { act, botStep, botToAct, closeRecap, leaveOpening, newSession, toggleKeep, type Recap, type Session } from '../src/session.ts';
import { Table } from '../src/Table.tsx';
import { earn, EMPTY, gameKey, parseWallet, REWARDS, rewardFor, wear } from '../src/wallet.ts';
import { chipText, handName, handWorth, recapText } from '../src/text.ts';

const begin = (seed: number, names = ['Anna', 'Ben', 'Cem'], rng: Rng = createRng(seed)) =>
  ({ rng, session: leaveOpening(newSession(names, {}, rng)) });

/** Spielt mit einfachen Zügen bis zum nächsten Rundenergebnis. */
function toRecap(session: Session, rng: Rng): Session {
  let s = session;
  while (!s.recap) {
    const { round } = s.game.half;
    let action: Action;
    if (round.phase === 'first-roll') action = { type: 'roll-all' };
    else if (round.phase === 'reveal') action = { type: 'reveal' };
    else if (canStop(round, s.game.config) && rng() < 0.3) action = { type: 'stay' };
    else action = currentTurn(round).throws < 2 ? { type: 'roll' } : { type: 'stay' };
    s = act(s, action, rng);
  }
  return s;
}

describe('Auswahl zum Beiseitelegen', () => {
  it('ist umkehrbar und gilt nur bis zum nächsten Wurf', () => {
    const { rng, session } = begin(1);
    let s = act(session, { type: 'roll-all' }, rng);
    s = toggleKeep(toggleKeep(toggleKeep(s, 0), 2), 0);
    expect(s.keep).toEqual([2]);
    s = act(s, { type: 'roll', keep: s.keep }, rng);
    expect(s.keep).toEqual([]);
    expect(currentTurn(s.game.half.round).aside).toEqual([false, false, true]);
  });
});

describe('Tischansicht', () => {
  const none = () => {};
  const render = (session: Session, viewer?: string) => renderToStaticMarkup(createElement(Table, {
    session, ...(viewer && { viewer }), onAct: none, onToggle: none, onCloseRecap: none, onMenu: none, onNewSetup: none,
  }));

  it('zeigt Knöpfe nur dem Spieler am Zug, die Auswahl aber allen', () => {
    const { rng, session } = begin(1);
    const s = toggleKeep(act(session, { type: 'roll-all' }, rng), 0);
    const player = playerToAct(s.game)!;
    const other = s.game.half.players.find((id) => id !== player)!;
    for (const html of [render(s), render(s, player)]) expect(html).toContain('Stehen lassen');
    const watching = render(s, other);
    expect(watching).not.toContain('Stehen lassen');
    expect(watching).not.toContain('Würfel würfeln');
    expect(watching).not.toContain('aria-pressed');
    expect(watching).toContain('<span>beiseite</span>');
    expect(watching).toContain(`${s.names[player]} ist am Zug`);
  });
});

describe('Computergegner', () => {
  const start = (seed: number) => {
    const rng = createRng(seed);
    return { rng, session: leaveOpening(newSession(['Anna', 'Bot', 'Cem'], {}, rng, [null, 'schwer', 'leicht'])) };
  };

  it('zieht nur für seine Plätze und bekommt keine Knöpfe', () => {
    const { rng, session } = start(1);
    expect(session.bots).toEqual({ p2: 'schwer', p3: 'leicht' });
    let s = session;
    for (let i = 0; i < 400 && s.game.loser === null; i++) {
      const player = playerToAct(s.game)!;
      expect(botToAct(s)).toBe(s.recap === null && player !== 'p1');
      if (s.recap) { s = closeRecap(s); continue; }
      if (!botToAct(s)) {
        expect(botStep(s, rng)).toBe(s);
        s = act(s, s.game.half.round.phase === 'first-roll' ? { type: 'roll-all' } : s.game.half.round.phase === 'reveal' ? { type: 'reveal' } : { type: 'stay' }, rng);
        continue;
      }
      const html = renderToStaticMarkup(createElement(Table, {
        session: s, onAct() {}, onToggle() {}, onCloseRecap() {}, onMenu() {}, onNewSetup() {},
      }));
      expect(html).toContain(`${s.names[player]} ist am Zug`);
      expect(html).not.toContain('Stehen lassen');
      s = botStep(s, rng);
    }
  });

  it('zeigt erst die Auswahl und würfelt dann genau die übrigen Würfel', () => {
    let seen = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { rng, session } = start(seed);
      let s = session;
      for (let i = 0; i < 40 && botToAct(s); i++) {
        const next = botStep(s, rng);
        if (next.keep.length > 0) {
          seen++;
          expect(next.game).toBe(s.game);
          const position = next.game.half.round.current;
          const after = botStep(next, rng).game.half.round.turns[position]!;
          for (const die of next.keep) expect(after.aside[die]).toBe(true);
        }
        s = next;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('Spielmenü', () => {
  it('zeigt die Hände in der Reihenfolge der Engine mit passenden Würfeln', () => {
    for (const { hand, dice } of RANKS) expect(recognizeHand(dice, true)).toEqual(hand);
    for (let i = 1; i < RANKS.length; i++) expect(compareHands(RANKS[i - 1]!.hand, RANKS[i]!.hand)).toBeGreaterThan(0);
  });

  it('verrät die Hand am Zug nur, solange sie offen liegt', () => {
    const { rng, session } = begin(1);
    expect(openHand(session)).toBeNull();
    let s = act(session, { type: 'roll-all' }, rng);
    const { round } = s.game.half;
    const turn = currentTurn(round);
    expect(openHand(s)).toMatchObject({ name: s.names[playerToAct(s.game)!], hand: recognizeHand(turn.dice!, turn.direct) });
    while (s.game.half.round.phase === 'throws') s = act(s, { type: 'roll' }, rng);
    // In der Aufdeckrunde liegt der letzte Wurf noch unter dem Becher.
    expect(currentTurn(s.game.half.round).covered).toBe(true);
    expect(openHand(s)).toBeNull();
  });
});

describe('Rundenergebnis', () => {
  it('zeigt die Würfel und Chips der beendeten Runde', () => {
    const { rng, session } = begin(2);
    const { recap, game } = toRecap(session, rng);
    expect(recap!.round.order).toHaveLength(3);
    expect(recap!.round.turns.every((t) => t.dice !== null)).toBe(true);
    expect(recap!.chips.byPlayer[recap!.result.loser]).toBeGreaterThan(0);
    expect(recap!.chipsBefore).toEqual(session.game.half.chips);
    expect(game.half.round.phase).toBe('first-roll');
  });

  it('führt durch ganze Partien und meldet jeden Abschnitt genau einmal', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { rng, session } = begin(seed);
      let s = session;
      const ended: string[] = [];
      while (s.game.loser === null) {
        s = toRecap(closeRecap(s), rng);
        const { pot, byPlayer } = s.recap!.chips;
        expect(Object.values(byPlayer).reduce((a, b) => a + b, pot)).toBe(13);
        if (s.recap!.stageLoser) ended.push(s.recap!.stage);
      }
      expect(ended).toEqual(['half-1', 'half-2', 'final'].slice(0, s.game.finished.length));
      expect(recapText(s, s.recap!).title).toBe(`${s.names[s.game.loser!]} verliert das Spiel`);
    }
  });

  it('übersteht Speichern und Laden mitten in der Runde', () => {
    const { rng, session } = begin(3);
    const s = act(session, { type: 'roll-all' }, rng);
    const copy = JSON.parse(JSON.stringify(s)) as Session;
    expect(toRecap(copy, createRng(9))).toEqual(toRecap(s, createRng(9)));
  });
});

describe('Texte', () => {
  const names = { p1: 'Anna', p2: 'Ben' };
  const recap = (result: Partial<Recap['result']>, stage: Recap['stage'] = 'half-1') =>
    ({ stage, result: { winner: 'p1', loser: 'p2', fromPot: 0, fromWinner: 0, schockAus: false, ...result } }) as Recap;

  it('nennt die Herkunft der Chips', () => {
    expect(chipText(recap({ fromPot: 1 }), names)).toBe('Ben bekommt 1 Chip aus der Mitte.');
    expect(chipText(recap({ fromPot: 2, fromWinner: 3 }), names)).toBe('Ben bekommt 2 Chips aus der Mitte und 3 Chips von Anna.');
    expect(chipText(recap({ schockAus: true }, 'final'), names)).toBe('Anna hat Schock aus. Damit verliert Ben sofort das Finale.');
  });

  it('nennt den Wert einer Hand in Chips', () => {
    const { config } = begin(1).session.game;
    expect(handWorth({ kind: 'hausnummer', value: 221 }, config, 'half-1')).toBe('1 Chip wert');
    expect(handWorth({ kind: 'schock', value: 5 }, config, 'half-1')).toBe('5 Chips wert');
    expect(handWorth({ kind: 'schock-aus', value: 1 }, config, 'final')).toBe('entscheidet das Finale');
  });

  it('benennt Hände', () => {
    expect(handName({ kind: 'strasse', value: 3 })).toBe('Straße 1-2-3');
    expect(handName({ kind: 'schock', value: 5 })).toBe('Schock 5');
  });
});

describe('Münzen und Skins', () => {
  const finish = (seed: number, levels: ('mittel' | null)[]) => {
    const rng = createRng(seed);
    let s = leaveOpening(newSession(levels.map((_, i) => `S${i}`), {}, rng, levels));
    const all = Object.fromEntries(Object.keys(s.names).map((id) => [id, 'mittel' as const]));
    while (s.game.loser === null) s = botStep(closeRecap({ ...s, bots: all }), rng);
    return { ...s, bots: Object.fromEntries(Object.entries(all).filter((_, i) => levels[i])) } as Session;
  };

  it('zahlt nach Platzierung, online mehr als gegen den Computer', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = finish(seed, [null, 'mittel', 'mittel']);
      const bot = rewardFor(s)!;
      const online = rewardFor({ ...s, bots: {} }, 'p1')!;
      expect(online.coins).toBe(bot.coins * 2);
      if (s.game.loser === 'p1') expect(bot.coins).toBe(REWARDS.computer.lost);
      seen.add(bot.coins);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([5, 10, 20]);
    const shared = finish(1, [null, null, 'mittel']);
    expect(rewardFor(shared)!.coins).toBe(REWARDS.shared);
    expect(rewardFor(shared, 'zuschauer')).toBeNull();
    expect(rewardFor(begin(1).session)).toBeNull();
  });

  it('zahlt jede Partie nur einmal, auch nach dem Neuladen', () => {
    const s = finish(3, [null, 'mittel']);
    const key = gameKey(s);
    const once = earn(EMPTY, key, 20);
    expect(earn(once, gameKey(JSON.parse(JSON.stringify(s)) as Session), 20)).toBe(once);
    expect(earn(once, gameKey(finish(4, [null, 'mittel'])), 5).coins).toBe(25);
  });

  it('kauft nur, was bezahlbar ist, und zieht den Preis einmal ab', () => {
    expect(wear(EMPTY, 'jade')).toBe(EMPTY);
    const bought = wear({ ...EMPTY, coins: 100 }, 'jade');
    expect(bought).toMatchObject({ coins: 40, skin: 'jade', owned: ['elfenbein', 'jade'] });
    expect(wear(wear(bought, 'elfenbein'), 'jade')).toEqual(bought);
  });

  it('übersteht kaputte Speicherstände', () => {
    for (const json of [null, '', 'x', 'null', '[]', '{"coins":-5,"skin":"gold","owned":"gold"}', '{"coins":1e99,"owned":["xx"]}']) {
      expect(parseWallet(json)).toEqual(EMPTY);
    }
    const w = wear({ ...EMPTY, coins: 100 }, 'jade');
    expect(parseWallet(JSON.stringify(w))).toEqual(w);
  });

  it('lässt Engine und Server in Ruhe', () => {
    // Kosmetik darf dort nicht einmal vorkommen, sonst könnte sie Ergebnisse ändern.
    for (const dir of ['engine', 'ai', 'session', 'server']) {
      const src = new URL(`../../${dir}/src/`, import.meta.url);
      for (const file of readdirSync(src)) expect(readFileSync(new URL(file, src), 'utf8'), file).not.toMatch(/skin|wallet|coins/i);
    }
  });
});

describe('Rundenende ohne Antippen', () => {
  it('das Ergebnis zeigt immer die fertige Runde, egal welcher Zug sie beendet', () => {
    const endedBy = new Set<Action['type']>();
    for (let seed = 1; seed <= 200; seed++) {
      const rng = createRng(seed);
      let s = newSession(['A', 'B', 'C'], { starterLock: seed % 2 > 0 }, rng);
      let last: Action['type'] = 'roll-all';
      for (let i = 0; i < 40 && !s.recap; i++) {
        const { round } = s.game.half;
        const action: Action = round.phase === 'first-roll' ? { type: 'roll-all' }
          : round.phase === 'reveal' ? { type: 'reveal' }
          : canStay(currentTurn(round)) && (currentTurn(round).throws >= 2 || rng() < 0.5) ? { type: 'stay' } : { type: 'roll' };
        last = action.type;
        s = act(s, action, rng);
      }
      const recap = s.recap!;
      endedBy.add(last);
      expect(recap.round.phase).toBe('done');
      expect(recap.round.revealed).toHaveLength(3);
      expect(recap.round.turns.every((t) => t.done)).toBe(true);
      expect(rankHands(recap.round.revealed)).toEqual(recap.result.ranking);
    }
    expect([...endedBy].sort()).toEqual(['reveal', 'stay']);
  });
});
