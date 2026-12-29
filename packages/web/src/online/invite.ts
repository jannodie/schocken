/** Einladung aus dem Link `?raum=CODE`. Sie überlebt die Weiterleitung beim Anmelden. */
const KEY = 'schocken.invite';

/** Merkt sich den Code aus der Adresse und räumt sie auf. Liefert, ob einer da war. */
export function takeInvite(): boolean {
  const url = new URL(location.href);
  const code = url.searchParams.get('raum');
  if (!code) return false;
  localStorage.setItem(KEY, code);
  url.searchParams.delete('raum');
  history.replaceState(null, '', url);
  return true;
}

export const pendingInvite = () => localStorage.getItem(KEY);
export const clearInvite = () => localStorage.removeItem(KEY);
export const inviteLink = (code: string) => `${location.origin}/?raum=${code}`;
