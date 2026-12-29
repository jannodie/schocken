import { MIN_PLAYERS } from '@schocken/engine';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { PresetChoice, PRESET_TEXT, type PresetId } from '../Setup.tsx';
import { connect, type Login, type OnlineApi, type RoomInfo } from './api.ts';
import { PubSetup, type PubSeat } from '../pub/PubSetup.tsx';
import { clearInvite, pendingInvite } from './invite.ts';
import { Invite } from './Invite.tsx';
import { OnlineTable } from './OnlineTable.tsx';
import { PubRoom } from './PubRoom.tsx';
import { useRoom } from './useRoom.ts';

/** Alles Online: anmelden, Namen wählen, Räume, Tisch. */
export function Online({ onBack }: { onBack: () => void }) {
  const [api, setApi] = useState<OnlineApi>();
  const [user, setUser] = useState<string | null>();
  const [name, setName] = useState<string | null>();
  const [room, setRoom] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { connect().then(setApi, () => setFailed(true)); }, []);
  useEffect(() => api?.onUser(setUser), [api]);
  useEffect(() => {
    setName(undefined);
    setRoom(null);
    if (api && user) api.read<string | null>('my_name').then(setName, () => setFailed(true));
  }, [api, user]);

  if (failed) return <Page title="Online spielen" onBack={onBack}><p role="alert">Keine Verbindung zum Server. Prüf dein Internet und versuch es noch einmal.</p></Page>;
  if (!api || user === undefined || (user && name === undefined)) return <Page title="Online spielen" onBack={onBack}><p>Verbindet …</p></Page>;
  if (user === null) return <SignIn api={api} onBack={onBack} />;
  if (name === null) return <NameForm api={api} onSaved={setName} onBack={onBack} />;
  if (room) return <RoomScreen key={room} api={api} user={user} id={room} onBack={() => setRoom(null)} />;
  return <Rooms api={api} name={name!} onOpen={setRoom} onRename={() => setName(null)} onBack={onBack} />;
}

function Page({ title, text, onBack, back = 'Zurück', children, actions }: {
  title: string; text?: string; onBack: () => void; back?: string; children?: ReactNode; actions?: ReactNode;
}) {
  return (
    <main className="page setup">
      <header className="setup-head">
        <div><h1 className="name">{title}</h1>{text && <p>{text}</p>}</div>
        <button type="button" className="quiet" onClick={onBack}>{back}</button>
      </header>
      {children}
      {actions && <div className="actions">{actions}</div>}
    </main>
  );
}

/** Führt eine Anfrage aus und merkt sich, ob sie läuft oder was schiefging. */
function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await task(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { busy, error, run };
}

function SignIn({ api, onBack }: { api: OnlineApi; onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const { busy, error, run } = useTask();
  const go = (login: Login) => run(async () => { await api.signIn(login, email.trim()); if (login === 'email') setSent(true); });
  return (
    <Page title="Online spielen" text={pendingInvite() ? 'Melde dich an, dann geht es in den Raum.' : 'Melde dich an, um mit Freunden zu spielen.'} onBack={onBack}>
      <section>
        {api.logins.includes('google') && <button disabled={busy} onClick={() => go('google')}>Mit Google anmelden</button>}
        {api.logins.includes('apple') && <button disabled={busy} onClick={() => go('apple')}>Mit Apple anmelden</button>}
      </section>
      {api.logins.includes('email') && (sent ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => api.enterCode(email.trim(), code)); }}>
          <p role="status">Wir haben dir eine Mail an <strong>{email}</strong> geschickt. Tipp den Code daraus hier ein.</p>
          <label htmlFor="code">Code</label>
          <input id="code" className="field" inputMode="numeric" autoComplete="one-time-code" required maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <button className="primary" disabled={busy || code.length < 6}>Anmelden</button>
          <button type="button" className="quiet" onClick={() => { setSent(false); setCode(''); }}>Andere E-Mail</button>
        </form>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void go('email'); }}>
          <label htmlFor="email">E-Mail</label>
          <input id="email" className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="primary" disabled={busy}>Code schicken</button>
        </form>
      ))}
      <p className="error" role="alert">{error}</p>
    </Page>
  );
}

function NameForm({ api, onSaved, onBack }: { api: OnlineApi; onSaved: (name: string) => void; onBack: () => void }) {
  const [name, setName] = useState('');
  const { busy, error, run } = useTask();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => { await api.read('set_name', { p_name: name.trim() }); onSaved(name.trim()); });
  };
  return (
    <Page title="Dein Name" text="So sehen dich die anderen am Tisch." onBack={onBack}>
      <form className="stack" onSubmit={submit}>
        <input className="field" aria-label="Dein Name" maxLength={16} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={busy || !name.trim()}>Weiter</button>
        <p className="error" role="alert">{error}</p>
      </form>
    </Page>
  );
}

function Rooms({ api, name, onOpen, onRename, onBack }: {
  api: OnlineApi; name: string; onOpen: (room: string) => void; onRename: () => void; onBack: () => void;
}) {
  const [rooms, setRooms] = useState<RoomInfo[]>();
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const { busy, error, run } = useTask();
  const enter = useCallback(async (body: Record<string, unknown>) => {
    onOpen((await api.play<{ room: string }>(body)).room);
  }, [api, onOpen]);

  useEffect(() => { api.read<RoomInfo[]>('my_rooms').then(setRooms, () => setRooms([])); }, [api]);
  useEffect(() => {
    const invite = pendingInvite();
    if (!invite) return;
    void run(async () => { clearInvite(); await enter({ type: 'join-room', code: invite }); });
    // Nur einmal beim Öffnen.
  }, []);

  return (
    <Page title="Deine Räume" text={`Du spielst als ${name}.`} onBack={onBack}>
      <p className="error" role="alert">{error}</p>
      {rooms && rooms.length > 0 && (
        <ul className="room-list">
          {rooms.map((r) => (
            <li key={r.id}>
              <button onClick={() => onOpen(r.id)}>
                <span className="name">{r.name}</span>
                <small>{r.running ? 'Partie läuft' : `${r.members} ${r.members === 1 ? 'Mitglied' : 'Mitglieder'}`}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => enter({ type: 'join-room', code })); }}>
        <label htmlFor="code">Mit Code beitreten</label>
        <div className="inline">
          <input id="code" className="field code" maxLength={8} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} />
          <button disabled={busy || code.trim().length < 8}>Beitreten</button>
        </div>
      </form>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => enter({ type: 'create-room', name: title.trim(), preset: 'standard' })); }}>
        <label htmlFor="title">Neuer Raum</label>
        <div className="inline">
          <input id="title" className="field" maxLength={30} autoComplete="off" placeholder="z. B. Stammtisch" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="primary" disabled={busy || !title.trim()}>Erstellen</button>
        </div>
      </form>
      <div className="pair">
        <button className="quiet" onClick={onRename}>Namen ändern</button>
        <button className="quiet" onClick={() => void api.signOut()}>Abmelden</button>
      </div>
    </Page>
  );
}

function RoomScreen({ api, user, id, onBack }: { api: OnlineApi; user: string; id: string; onBack: () => void }) {
  const { room, offline, refresh, apply } = useRoom(api, id, user);
  const { busy, error, run } = useTask();
  const [pubSetup, setPubSetup] = useState(false);
  // Die beendete Partie bleibt offen, bis man das Ergebnis selbst schließt.
  const [open, setOpen] = useState<string | null>(null);
  const game = room?.game ?? null;
  useEffect(() => { if (game?.status === 'running') { setOpen(game.id); setPubSetup(false); } }, [game?.id, game?.status]);

  if (room === undefined) return <Page title="Raum" onBack={onBack}><p>{offline ? 'Keine Verbindung. Wir versuchen es weiter.' : 'Lädt …'}</p></Page>;
  if (room === null) return <Page title="Raum" onBack={onBack}><p>Du bist nicht mehr in diesem Raum.</p></Page>;
  const leads = room.host === user;
  if (game?.kind === 'pub' && open === game.id) {
    return (
      <PubRoom key={game.id} api={api} game={game} leads={leads} offline={offline}
        onMoved={apply} onRefresh={refresh} onDone={() => setOpen(null)} onLeave={onBack}>
        <Invite code={room.code} name={room.name} />
      </PubRoom>
    );
  }
  if (game?.kind === 'dice' && open === game.id) {
    return <OnlineTable key={game.id} api={api} user={user} game={game} offline={offline}
      onMoved={apply} onRefresh={() => void refresh()} onDone={() => setOpen(null)} onLeave={onBack} />;
  }

  const host = room.members.find((m) => m.id === room.host)?.name;
  const send = (body: Record<string, unknown>) => run(async () => { await api.play({ room: id, ...body }); await refresh(); });
  if (leads && pubSetup) {
    // Wer zuletzt dabei war, sitzt gleich wieder am Tisch.
    const before = game?.kind === 'pub' ? game.view : null;
    const seats: PubSeat[] = before
      ? before.tally.players.map((id) => {
          const member = room.members.find((m) => m.id === id);
          return member ? { member: id, name: member.name } : { name: before.names[id]! };
        })
      : room.members.map((m) => ({ member: m.id, name: m.name }));
    return (
      <PubSetup initial={seats} members={room.members} busy={busy} problem={error} onBack={() => setPubSetup(false)}
        onStart={(chosen, starter) => void send({
          type: 'start-pub', starter, seats: chosen.map(({ member, name }) => (member ? { member } : { guest: name })),
        })} />
    );
  }
  return (
    <Page title={room.name} text={`Code ${room.code}`} onBack={onBack} back="Räume" actions={
      <>
        <p className="error" role="alert">{offline ? 'Keine Verbindung. Wir versuchen es weiter.' : error}</p>
        {leads
          ? (
            <>
              <button className="primary" disabled={busy || room.members.length < MIN_PLAYERS} onClick={() => send({ type: 'start-game' })}>
                {room.members.length < MIN_PLAYERS ? 'Zum Spielen fehlt noch jemand' : 'Partie starten'}
              </button>
              <button disabled={busy} onClick={() => setPubSetup(true)}>Kneipe: mit echten Würfeln</button>
            </>
          )
          : <p className="waiting">{host ?? 'Die Leitung'} startet die Partie.</p>}
      </>
    }>
      <Invite code={room.code} name={room.name} />
      <section aria-labelledby="members-title">
        <div className="section-head"><h2 id="members-title">Mitglieder</h2><span>{room.members.length} von 10</span></div>
        <ul className="roll-list">
          {room.members.map((m) => (
            <li key={m.id}><span className="name">{m.name}{m.id === user && ' (du)'}</span>{m.id === room.host && <span>leitet</span>}</li>
          ))}
        </ul>
      </section>
      {room.table.length > 0 && (
        <section aria-labelledby="table-title">
          <h2 id="table-title">Raumtabelle</h2>
          <table className="standings">
            <thead><tr><th>Name</th><th>Partien</th><th>Verloren</th></tr></thead>
            <tbody>{room.table.map((t) => <tr key={t.id}><td className="name">{t.name}</td><td>{t.played}</td><td>{t.lost}</td></tr>)}</tbody>
          </table>
        </section>
      )}
      {leads
        ? <PresetChoice value={room.preset} disabled={busy} onChange={(preset: PresetId) => void send({ type: 'set-preset', preset })} />
        : <p><strong>Regelwerk {PRESET_TEXT[room.preset].title}:</strong> {PRESET_TEXT[room.preset].text}</p>}
      <button className="quiet" disabled={busy} onClick={() => run(async () => { await api.play({ type: 'leave-room', room: id }); onBack(); })}>Raum verlassen</button>
    </Page>
  );
}
