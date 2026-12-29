import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';

const migrations = new URL('../../../supabase/migrations/', import.meta.url);

/** Was Supabase mitbringt, bevor unsere Migrationen laufen, samt seiner großzügigen Standardrechte. */
const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

export type Role = 'anon' | 'authenticated' | 'service_role';

/** Eine frische Datenbank mit unserem Schema, wie Supabase sie anlegt. */
export async function openDatabase() {
  const db = await PGlite.create();
  await db.exec(SUPABASE);
  for (const file of readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(file, migrations), 'utf8'));
  }

  /** Führt SQL mit genau den Rechten aus, die der Nutzer über die Supabase-API hätte. */
  const query = <T = Record<string, unknown>>(role: Role, user: string | null, sql: string, params: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql, params)).rows;
    });

  /** Wie supabase.rpc(). */
  const rpc = async (role: Role, user: string | null, fn: string, args: Record<string, unknown> = {}) => {
    if (!/^[a-z_]+$/.test(fn) || !Object.keys(args).every((k) => /^[a-z_]+$/.test(k))) throw new Error('Ungültiger Name');
    const list = Object.keys(args).map((name, i) => `${name} => $${i + 1}`).join(', ');
    const rows = await query<{ result: unknown }>(role, user, `select public.${fn}(${list}) as result`, Object.values(args));
    return rows[0]?.result ?? null;
  };

  const addUser = async (id: string, name: string) => {
    await db.query('insert into auth.users values ($1) on conflict do nothing', [id]);
    await rpc('authenticated', id, 'set_name', { p_name: name });
  };
  return { db, query, rpc, addUser, call: (fn: string, args: Record<string, unknown>) => rpc('service_role', null, fn, args) };
}
