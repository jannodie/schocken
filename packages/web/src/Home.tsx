import { useRef } from 'react';
import { MuteButton } from './audio/SoundControls.tsx';
import { BarScene } from './BarScene.tsx';
import { DieFace } from './Dice.tsx';
import { Menu } from './Menu.tsx';
import type { Session } from './session.ts';
import { CoinCount } from './Shop.tsx';
import { STAGE_NAME } from './text.ts';
import { useWallet } from './wallet.ts';

interface Props {
  /** Eine unterbrochene Partie an diesem Gerät. */
  running: Session | null;
  pubRunning: boolean;
  onResume: () => void;
  onLocal: () => void;
  onPub: () => void;
  onShop: () => void;
  /** Fehlt, solange kein Server eingerichtet ist. */
  onOnline?: (() => void) | undefined;
}

/** Hauptmenü: Man steht an der Theke und sagt dem Wirt, was man spielen will. */
export function Home({ running, pubRunning, onResume, onLocal, onPub, onShop, onOnline }: Props) {
  const { coins } = useWallet();
  const hands = useRef<HTMLDialogElement>(null);
  return (
    <main className="home">
      <BarScene />
      <div className="corner is-left">
        <button onClick={() => hands.current?.showModal()}>Hände</button>
        <MuteButton />
      </div>
      <button className="corner is-right" onClick={onShop}>Shop <CoinCount coins={coins} /></button>
      <div className="sign">
        <h1>Schocken</h1>
        <span className="mini-dice" aria-hidden="true"><DieFace value={1} /><DieFace value={1} /><DieFace value={1} /></span>
      </div>
      <div className="actions">
        {running && (
          <button className="primary" onClick={onResume}>Weiterspielen<small className="name">{progress(running)}</small></button>
        )}
        <div className="modes">
          <button disabled={!onOnline} onClick={onOnline}>Online<small>{onOnline ? 'jeder am eigenen Handy' : 'noch nicht eingerichtet'}</small></button>
          <button className={running ? '' : 'primary'} onClick={onLocal}>Lokal<small>{running ? 'beendet die laufende Partie' : 'alle an einem Gerät'}</small></button>
          <button onClick={onPub}>Kneipe<small>{pubRunning ? 'Partie läuft' : 'mit echten Würfeln'}</small></button>
        </div>
      </div>
      <Menu session={null} dialog={hands} start="hands" />
    </main>
  );
}

function progress({ game, names, screen }: Session): string {
  const where = screen === 'opening' ? 'Noch vor der 1. Halbzeit' : `${STAGE_NAME[game.stage]}, Runde ${game.half.results.length + 1}`;
  return `${where}: ${Object.values(names).join(', ')}`;
}
