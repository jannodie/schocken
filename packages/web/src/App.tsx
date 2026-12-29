import { PRESETS } from '@schocken/engine';
import { useRef, useState } from 'react';
import { Home } from './Home.tsx';
import { Menu } from './Menu.tsx';
import { Opening } from './Opening.tsx';
import { act, closeRecap, leaveOpening, newSession, toggleKeep } from './session.ts';
import { Setup, type PresetId } from './Setup.tsx';
import { Table } from './Table.tsx';
import { deviceRng, useSession } from './useSession.ts';

export function App() {
  const { session, update, toggle } = useSession();
  const [last, setLast] = useState<{ names: readonly string[]; preset: PresetId }>(() => ({
    names: session ? Object.values(session.names) : ['', '', ''],
    preset: session?.game.config.gapRule === 'fill-up' ? 'auffuellen' : 'standard',
  }));
  // Jedes Öffnen beginnt im Hauptmenü. Eine gespeicherte Partie geht dort weiter.
  const [view, setView] = useState<'home' | 'setup' | 'game'>('home');
  const menu = useRef<HTMLDialogElement>(null);

  const start = (names: readonly string[], preset: PresetId) => {
    setLast({ names, preset });
    update(() => newSession(names, PRESETS[preset], deviceRng));
    setView('game');
  };
  const leave = (to: 'home' | 'setup') => { menu.current?.close(); update(() => null); setView(to); };

  if (view === 'setup') {
    return <Setup initialNames={last.names} initialPreset={last.preset} onStart={start} onBack={() => setView('home')} />;
  }
  if (view === 'home' || !session) {
    return <Home running={session?.game.loser === null ? session : null} onResume={() => setView('game')} onNew={() => setView('setup')} />;
  }
  if (session.screen === 'opening') {
    return <Opening session={session} onContinue={() => update((s) => s && leaveOpening(s))} />;
  }
  return (
    <>
      <Table session={session}
        onAct={(action) => update((s) => s && act(s, action, deviceRng))}
        onToggle={(die) => toggle((s) => s && toggleKeep(s, die))}
        onCloseRecap={() => (session.game.loser ? start(last.names, last.preset) : update((s) => s && closeRecap(s)))}
        onMenu={() => menu.current?.showModal()}
        onNewSetup={() => leave('setup')} />
      <Menu session={session} dialog={menu} onQuit={() => leave('home')} />
    </>
  );
}
