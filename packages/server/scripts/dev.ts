// Test-Server ohne Supabase: echtes Schema und echter Spielserver, aber die Anmeldung
// glaubt jedem. Nur für Browser-Tests und zum Entwickeln, lauscht nur auf diesem Rechner.
// Aufruf: node scripts/dev.ts [Port]
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { handle, RequestError } from '../src/index.ts';
import { openDatabase } from '../tests/db.ts';

const port = Number(process.argv[2] ?? 5198);
const { db, rpc, call } = await openDatabase();
const rng = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
const READS = ['my_name', 'set_name', 'my_rooms', 'room_state', 'touch'];

async function answer(path: string, user: string, body: any): Promise<unknown> {
  if (path === '/login') {
    const h = createHash('sha256').update(String(body.email)).digest('hex');
    const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
    await db.query('insert into auth.users values ($1) on conflict do nothing', [id]);
    return id;
  }
  if (!user) throw new RequestError('Nicht angemeldet.');
  if (path === '/play') return handle(body, user, call, rng);
  if (path === '/read' && READS.includes(body.fn)) return rpc('authenticated', user, body.fn, body.args);
  throw new RequestError('Unbekannte Adresse.');
}

createServer(async (req, res) => {
  const reply = (status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST') return reply(200, {});
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try {
    reply(200, { result: await answer(req.url ?? '', String(req.headers['x-user'] ?? ''), JSON.parse(raw)) });
  } catch (error) {
    if (!(error instanceof RequestError)) console.error(error);
    reply(400, { error: error instanceof RequestError ? error.message : 'Der Server hat gerade ein Problem.' });
  }
}).listen(port, '127.0.0.1', () => console.log(`Test-Server auf http://127.0.0.1:${port}`));
