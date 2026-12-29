import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import type { Login, OnlineApi } from './api.ts';

export function createSupabaseApi(url: string, key: string, logins: readonly Login[]): OnlineApi {
  const client = createClient(url, key);
  return {
    logins,
    onUser(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => listener(session?.user.id ?? null));
      return () => data.subscription.unsubscribe();
    },
    async signIn(login, email) {
      const back = location.origin;
      const { error } = login === 'email'
        ? await client.auth.signInWithOtp({ email: email!, options: { emailRedirectTo: back } })
        : await client.auth.signInWithOAuth({ provider: login, options: { redirectTo: back } });
      if (error) throw new Error('Die Anmeldung hat nicht geklappt. Versuch es gleich noch einmal.');
    },
    async enterCode(email, code) {
      const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
      if (error) throw new Error('Der Code stimmt nicht oder ist abgelaufen.');
    },
    async signOut() { await client.auth.signOut({ scope: 'local' }); },
    async read<T>(fn: string, args?: Record<string, unknown>) {
      const { data, error } = await client.rpc(fn, args);
      if (error) throw new Error('Der Server antwortet gerade nicht.');
      return data as T;
    },
    async play<T>(body: Record<string, unknown>) {
      const { data, error } = await client.functions.invoke('play', { body });
      if (!error) return data as T;
      const reply = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
      throw new Error(typeof reply?.error === 'string' ? reply.error : 'Der Server antwortet gerade nicht.');
    },
    watch(room, onChange) {
      const channel = client.channel(`raum-${room}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'games', filter: `room_id=eq.${room}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${room}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${room}` }, onChange)
        // Nach jedem Verbinden nachsehen, was in der Zwischenzeit war.
        .subscribe((status) => { if (status === 'SUBSCRIBED') onChange(); });
      return () => { void client.removeChannel(channel); };
    },
  };
}
