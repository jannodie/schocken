import { useRef, type CSSProperties } from 'react';
import { Cup, DieFace } from './Dice.tsx';
import { Menu } from './Menu.tsx';
import type { Session } from './session.ts';
import { CoinCount } from './Shop.tsx';
import { STAGE_NAME } from './text.ts';
import { useWallet } from './wallet.ts';

/** Hauptmenü: der leere Spieltisch. `running` ist eine unterbrochene Partie. */
export function Home({ running, onResume, onNew, onShop, onOnline }: { running: Session | null; onResume: () => void; onNew: () => void; onShop: () => void; onOnline?: (() => void) | undefined }) {
  const { coins } = useWallet();
  const hands = useRef<HTMLDialogElement>(null);
  return (
    <main className="table home">
      <div className="ring" style={{ '--rows': 1, '--top': '0px' } as CSSProperties}>
        <div className="felt" />
        <section className="stage">
          <h1>Schocken</h1>
          {/* Schmuck: der beste Wurf des Spiels, Schock aus. */}
          <div className="dice just-rolled" aria-hidden="true">
            {[0, 1, 2].map((i) => <div key={i} className="die-slot"><DieFace value={1} /></div>)}
            <Cup className="cup-big cup-over" />
          </div>
        </section>
      </div>
      <div className="actions">
        {running && (
          <button className="primary" onClick={onResume}>Weiterspielen<small className="name">{progress(running)}</small></button>
        )}
        <div className="pair">
          <button className={running ? '' : 'primary'} onClick={onNew}>
            Neues Spiel{running && <small>beendet die laufende Partie</small>}
          </button>
          {onOnline && <button onClick={onOnline}>Online</button>}
        </div>
        <div className="pair">
          <button onClick={onShop}>Shop <CoinCount coins={coins} /></button>
          <button onClick={() => hands.current?.showModal()}>Hände</button>
        </div>
      </div>
      <Menu session={null} dialog={hands} />
    </main>
  );
}

function progress({ game, names, screen }: Session): string {
  const where = screen === 'opening' ? 'Noch vor der 1. Halbzeit' : `${STAGE_NAME[game.stage]}, Runde ${game.half.results.length + 1}`;
  return `${where}: ${Object.values(names).join(', ')}`;
}
