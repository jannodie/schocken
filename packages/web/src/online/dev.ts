import type { OnlineApi } from './api.ts';

/** Verbindung zum Test-Server. Die Anmeldung ist dort nur vorgetäuscht. */
export function createDevApi(base: string): OnlineApi {
  const listeners = new Set<(user: string | null) => void>();
  const user = () => sessionStorage.getItem('dev-user');
  const post = async <T>(path: string, body: unknown): Promise<T> => {
    const response = await fetch(base + path, { method: 'POST', headers: { 'x-user': user() ?? '' }, body: JSON.stringify(body) });
    const reply = await response.json();
    if (!response.ok) throw new Error(reply.error);
    return reply.result as T;
  };
  const tell = () => listeners.forEach((l) => l(user()));
  return {
    logins: ['email'],
    onUser(listener) { listeners.add(listener); listener(user()); return () => listeners.delete(listener); },
    // Adressen mit `code+` am Anfang warten auf den Code 123456, alle anderen sind sofort drin.
    async signIn(_login, email) {
      if (email?.startsWith('code+')) return;
      sessionStorage.setItem('dev-user', await post<string>('/login', { email })); tell();
    },
    async enterCode(email, code) {
      if (code !== '123456') throw new Error('Der Code stimmt nicht oder ist abgelaufen.');
      sessionStorage.setItem('dev-user', await post<string>('/login', { email })); tell();
    },
    async signOut() { sessionStorage.removeItem('dev-user'); tell(); },
    read: <T>(fn: string, args = {}) => post<T>('/read', { fn, args }),
    play: <T>(body: Record<string, unknown>) => post<T>('/play', body),
    watch(_room, onChange) {
      const timer = setInterval(onChange, 300);
      return () => clearInterval(timer);
    },
  };
}
