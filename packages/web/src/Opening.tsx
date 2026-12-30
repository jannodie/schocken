import { houseNumber } from '@schocken/engine';
import { useEffect } from 'react';
import { play } from './audio/audio.ts';
import { DieFace } from './Dice.tsx';
import type { Session } from './session.ts';

export function Opening({ session, onContinue }: { session: Session; onContinue: () => void }) {
  const { game, names } = session;
  useEffect(() => { play('shake'); for (const wait of [420, 480, 560]) play('die', wait); }, []);
  return (
    <main className="page">
      <header>
        <h1>{names[game.half.starter]} beginnt</h1>
        <p>Die höchste Hausnummer fängt an.</p>
      </header>
      {game.opening.map((rolls, i) => (
        <section key={i}>
          <h2>{i === 0 ? 'Alle würfeln' : 'Stechen bei Gleichstand'}</h2>
          <ul className="roll-list">
            {rolls.map(({ player, dice }) => (
              <li key={player}>
                <span className="name">{names[player]}</span>
                <span className="mini-dice">{dice.map((d, j) => <DieFace key={j} value={d} />)}</span>
                <strong className="number">{houseNumber(dice)}</strong>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="actions"><button className="primary" onClick={onContinue}>1. Halbzeit starten</button></div>
    </main>
  );
}
