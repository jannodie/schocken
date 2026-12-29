import { LEVELS, type Level } from '@schocken/ai';
import { MAX_PLAYERS, MIN_PLAYERS, PRESETS } from '@schocken/engine';
import { useState, type FormEvent } from 'react';

export type PresetId = keyof typeof PRESETS;

export const PRESET_TEXT: Record<PresetId, { title: string; text: string }> = {
  standard: { title: 'Standard', text: 'Reicht die Mitte nicht, bekommt der Verlierer nur den Rest.' },
  auffuellen: { title: 'Auffüllen', text: 'Reicht die Mitte nicht, zahlt der Gewinner die Differenz.' },
};

const LEVEL_TEXT: Record<Level, string> = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };

interface Props {
  initialNames: readonly string[];
  /** Stufe je Platz; null oder nichts ist ein Mensch. */
  initialLevels: readonly (Level | null)[];
  initialPreset: PresetId;
  onStart: (names: string[], levels: (Level | null)[], preset: PresetId) => void;
  onBack: () => void;
}

export function Setup({ initialNames, initialLevels, initialPreset, onStart, onBack }: Props) {
  const [names, setNames] = useState(() => initialNames.map((name, id) => ({ id, name, level: initialLevels[id] ?? null })));
  const [preset, setPreset] = useState(initialPreset);
  const [error, setError] = useState('');

  const change = (id: number, part: { name: string } | { level: Level | null }) => {
    setError('');
    setNames(names.map((n) => (n.id === id ? { ...n, ...part } : n)));
  };
  const fallback = (level: Level | null, i: number) => `${level ? 'Computer' : 'Spieler'} ${i + 1}`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Leere Felder bekommen den angezeigten Platzhalter als Namen.
    const final = names.map((n, i) => n.name.trim() || fallback(n.level, i));
    if (new Set(final.map((n) => n.toLowerCase())).size !== final.length) {
      setError('Jeder Name darf nur einmal vorkommen.');
      return;
    }
    if (names.every((n) => n.level)) {
      setError('Mindestens ein Mensch muss mitspielen.');
      return;
    }
    onStart(final, names.map((n) => n.level), preset);
  };

  return (
    <form className="page setup" onSubmit={submit}>
      <header className="setup-head">
        <div>
          <h1>Neues Spiel</h1>
          <p>Jeder Platz ist ein Mensch oder der Computer.</p>
        </div>
        <button type="button" className="quiet" onClick={onBack}>Zurück</button>
      </header>

      <section aria-labelledby="players-title">
        <div className="section-head">
          <h2 id="players-title">Spieler</h2>
          <span>{names.length} von {MAX_PLAYERS}, in Sitzreihenfolge</span>
        </div>
        <ol className="name-list">
          {names.map(({ id, name, level }, i) => (
            <li key={id}>
              <input value={name} maxLength={16} autoComplete="off" placeholder={fallback(level, i)}
                aria-label={`Name von Spieler ${i + 1}`}
                onChange={(e) => change(id, { name: e.target.value })} />
              <select value={level ?? ''} aria-label={`Wer spielt auf Platz ${i + 1}`}
                onChange={(e) => change(id, { level: (e.target.value || null) as Level | null })}>
                <option value="">Mensch</option>
                <optgroup label="Computer">
                  {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_TEXT[l]}</option>)}
                </optgroup>
              </select>
              <button type="button" className="quiet remove" disabled={names.length <= MIN_PLAYERS}
                aria-label={`Spieler ${i + 1} entfernen`}
                onClick={() => { setError(''); setNames(names.filter((n) => n.id !== id)); }}>
                ×
              </button>
            </li>
          ))}
        </ol>
        <button type="button" disabled={names.length >= MAX_PLAYERS}
          onClick={() => setNames([...names, { id: Math.max(...names.map((n) => n.id)) + 1, name: '', level: null }])}>
          Spieler hinzufügen
        </button>
      </section>

      <PresetChoice value={preset} onChange={setPreset} />

      <div className="actions">
        <p className="error" role="alert">{error}</p>
        <button className="primary">Um den Beginn würfeln</button>
      </div>
    </form>
  );
}

export function PresetChoice({ value, disabled, onChange }: { value: PresetId; disabled?: boolean; onChange: (id: PresetId) => void }) {
  return (
    <fieldset disabled={disabled}>
      <legend>Regelwerk</legend>
      {(Object.keys(PRESET_TEXT) as PresetId[]).map((id) => (
        <label key={id} className="preset">
          <input type="radio" name="preset" checked={value === id} onChange={() => onChange(id)} />
          <span><strong>{PRESET_TEXT[id].title}</strong>{PRESET_TEXT[id].text}</span>
        </label>
      ))}
    </fieldset>
  );
}
