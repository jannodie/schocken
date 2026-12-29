import type { Level } from '@schocken/ai';
import { PRESETS } from '@schocken/engine';
import { useEffect, useRef, useState } from 'react';
import { Home } from './Home.tsx';
import { Menu } from './Menu.tsx';
import { onlineReady } from './online/api.ts';
import { pendingInvite, takeInvite } from './online/invite.ts';
import { Online } from './online/Online.tsx';
import { LocalPub, pubRunning } from './pub/LocalPub.tsx';
import { Opening } from './Opening.tsx';
import { act, botStep, closeRecap, leaveOpening, newSession, toggleKeep } from './session.ts';
import { Backdrop } from './Backdrop.tsx';
import { changeWallet, earn, gameKey, rewardFor, useWallet } from './wallet.ts';
import { Shop } from './Shop.tsx';
import { Setup, type PresetId } from './Setup.tsx';
import { Table } from './Table.tsx';
import { deviceRng, useSession } from './useSession.ts';

export function App() {
  const { skin } = useWallet();
  useEffect(() => { document.documentElement.dataset.skin = skin; }, [skin]);
  return <><Backdrop /><Screens /></>;
}

function Screens() {
  const { session, update, toggle } = useSession();
  const [last, setLast] = useState<{ names: readonly string[]; levels: readonly (Level | null)[]; preset: PresetId }>(() => ({
    names: session ? Object.values(session.names) : ['', '', ''],
    levels: session ? Object.keys(session.names).map((id) => session.bots[id] ?? null) : [],
    preset: session?.game.config.gapRule === 'fill-up' ? 'auffuellen' : 'standard',
  }));
  // Jedes Öffnen beginnt im Hauptmenü. Eine gespeicherte Partie geht dort weiter.
  const [view, setView] = useState<'home' | 'setup' | 'game' | 'online' | 'shop' | 'pub'>(() => (onlineReady && (takeInvite() || pendingInvite()) ? 'online' : 'home'));
  const reward = session && rewardFor(session);
  useEffect(() => {
    if (session && reward) changeWallet((w) => earn(w, gameKey(session), reward.coins));
  }, [session?.game.loser]);

  const menu = useRef<HTMLDialogElement>(null);
  // Solange das Menü offen ist, wartet auch der Computer.
  const [paused, setPaused] = useState(false);

  const start = (names: readonly string[], levels: readonly (Level | null)[], preset: PresetId) => {
    setLast({ names, levels, preset });
    update(() => newSession(names, PRESETS[preset], deviceRng, levels));
    setView('game');
  };
  const leave = (to: 'home' | 'setup') => { menu.current?.close(); setPaused(false); update(() => null); setView(to); };

  if (view === 'online') return <Online onBack={() => setView('home')} />;
  if (view === 'pub') return <LocalPub onBack={() => setView('home')} onShare={onlineReady ? () => setView('online') : undefined} />;
  if (view === 'shop') return <Shop onBack={() => setView('home')} />;
  if (view === 'setup') {
    return <Setup initialNames={last.names} initialLevels={last.levels} initialPreset={last.preset} onStart={start} onBack={() => setView('home')} />;
  }
  if (view === 'home' || !session) {
    return <Home running={session?.game.loser === null ? session : null} onResume={() => setView('game')} onLocal={() => setView('setup')} onShop={() => setView('shop')}
      onPub={() => setView('pub')} pubRunning={pubRunning()}
      onOnline={onlineReady ? () => setView('online') : undefined} />;
  }
  if (session.screen === 'opening') {
    return <Opening session={session} onContinue={() => update((s) => s && leaveOpening(s))} />;
  }
  return (
    <>
      <Table session={session} paused={paused} reward={reward}
        onBot={() => update((s) => s && botStep(s, deviceRng))}
        onAct={(action) => update((s) => s && act(s, action, deviceRng))}
        onToggle={(die) => toggle((s) => s && toggleKeep(s, die))}
        onCloseRecap={() => (session.game.loser ? start(last.names, last.levels, last.preset) : update((s) => s && closeRecap(s)))}
        onMenu={() => { menu.current?.showModal(); setPaused(true); }}
        onNewSetup={() => leave('setup')} />
      <Menu session={session} dialog={menu} onQuit={() => leave('home')} onClose={() => setPaused(false)} />
    </>
  );
}
