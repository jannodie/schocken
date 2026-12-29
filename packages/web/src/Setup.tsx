import { MAX_PLAYERS, MIN_PLAYERS, PRESETS } from '@schocken/engine';
import { useState, type FormEvent } from 'react';

export type PresetId = keyof typeof PRESETS;

const PRESET_TEXT: Record<PresetId, { title: string; text: string }> = {
  standard: { title: 'Standard', text: 'Reicht die Mitte nicht, bekommt der Verlierer nur den Rest.' },
  auffuellen: { title: 'Auffüllen', text: 'Reicht die Mitte nicht, zahlt der Gewinner die Differenz.' },
};

interface Props {
  initialNames: readonly string[];
  initialPreset: PresetId;
  onStart: (names: string[], preset: PresetId) => void;
  onBack: () => void;
}

export function Setup({ initialNames, initialPreset, onStart, onBack }: Props) {
  const [names, setNames] = useState(() => initialNames.map((name, id) => ({ id, name })));
  const [preset, setPreset] = useState(initialPreset);
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Leere Felder bekommen den angezeigten Platzhalter als Namen.
    const final = names.map((n, i) => n.name.trim() || `Spieler ${i + 1}`);
    if (new Set(final.map((n) => n.toLowerCase())).size !== final.length) {
      setError('Jeder Name darf nur einmal vorkommen.');
      return;
    }
    onStart(final, preset);
  };

  return (
    <form className="page setup" onSubmit={submit}>
      <header className="setup-head">
        <div>
          <h1>Neues Spiel</h1>
          <p>Ein Gerät, alle spielen reihum.</p>
        </div>
        <button type="button" className="quiet" onClick={onBack}>Zurück</button>
      </header>

      <section aria-labelledby="players-title">
        <div className="section-head">
          <h2 id="players-title">Spieler</h2>
          <span>{names.length} von {MAX_PLAYERS}, in Sitzreihenfolge</span>
        </div>
        <ol className="name-list">
          {names.map(({ id, name }, i) => (
            <li key={id}>
              <input value={name} maxLength={16} autoComplete="off" placeholder={`Spieler ${i + 1}`}
                aria-label={`Name von Spieler ${i + 1}`}
                onChange={(e) => {
                  setError('');
                  setNames(names.map((n) => (n.id === id ? { id, name: e.target.value } : n)));
                }} />
              <button type="button" className="quiet" disabled={names.length <= MIN_PLAYERS}
                aria-label={`Spieler ${i + 1} entfernen`}
                onClick={() => { setError(''); setNames(names.filter((n) => n.id !== id)); }}>
                Entfernen
              </button>
            </li>
          ))}
        </ol>
        <button type="button" disabled={names.length >= MAX_PLAYERS}
          onClick={() => setNames([...names, { id: Math.max(...names.map((n) => n.id)) + 1, name: '' }])}>
          Spieler hinzufügen
        </button>
      </section>

      <fieldset>
        <legend>Regelwerk</legend>
        {(Object.keys(PRESET_TEXT) as PresetId[]).map((id) => (
          <label key={id} className="preset">
            <input type="radio" name="preset" checked={preset === id} onChange={() => setPreset(id)} />
            <span><strong>{PRESET_TEXT[id].title}</strong>{PRESET_TEXT[id].text}</span>
          </label>
        ))}
      </fieldset>

      <div className="actions">
        <p className="error" role="alert">{error}</p>
        <button className="primary">Um den Beginn würfeln</button>
      </div>
    </form>
  );
}
