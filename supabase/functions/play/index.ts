import { withSupabase } from 'npm:@supabase/server@1';
// Erzeugt von `npm run bundle -w @schocken/server`.
import { handle, RequestError } from './server.gen.js';

const rng = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

// `auth: 'user'` lässt nur geprüfte Logins durch und kümmert sich um CORS.
export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const call = async (fn: string, args: Record<string, unknown>) => {
      const { data, error } = await ctx.supabaseAdmin.rpc(fn, args);
      if (error) throw new Error(`${fn}: ${error.message}`);
      return data;
    };
    try {
      const body = await req.json().catch(() => null);
      return Response.json(await handle(body, ctx.userClaims!.id, call, rng));
    } catch (error) {
      if (error instanceof RequestError) return Response.json({ error: error.message }, { status: 400 });
      console.error(error);
      return Response.json({ error: 'Der Server hat gerade ein Problem.' }, { status: 500 });
    }
  }),
};
