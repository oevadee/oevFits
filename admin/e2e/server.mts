import { createServer } from 'node:http';

/**
 * Stands in for Supabase in the tests, as the real database is in another repository. It keeps rows and files like
 * oevDB does for one person, with two pieces in the wardrobe. Started by playwright.config.ts.
 */
const PORT = 54997;
const PERSON = {
  id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'adi@example.com', app_metadata: {}, user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
function newSession() {
  const expires_at = Math.floor(Date.now() / 1000) + 3600;
  const access_token = [part({ alg: 'HS256', typ: 'JWT' }), part({ sub: PERSON.id, email: PERSON.email, role: 'authenticated', exp: expires_at }), 'c2ln'].join('.');
  return { access_token, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600, expires_at, user: PERSON };
}

type Row = Record<string, unknown> & { id: string };
const piece = (id: string, name: string, category: string): Row => ({
  id, name, category, seasons: [], warmth: 3, pattern: 'solid', colors: [{ hex: '#202020', share: 1 }], rain_ok: false, occasions: [],
  status: 'available', note: '', created_at: 1000, updated_at: 1000, deleted_at: null,
});
const start = (): Record<string, Row[]> => ({ garments: [piece('g1', 'Black tee', 'tshirt'), piece('g2', 'Blue jeans', 'pants')] });
let tables = start();
let files = new Map<string, { type: string; bytes: Buffer }>();

const FRIEND = { user_id: '00000000-0000-4000-8000-000000000002', username: 'ana.k', display_name: 'Ana', avatar_path: null };
const functions: Record<string, () => unknown> = {
  my_profile: () => ({ username: 'adi.k', displayName: 'Adi', avatarPath: null }),
  my_account: () => [{ username: 'adi.k' }],
  my_settings: () => ({ accentTheme: null, preference: null }),
  save_settings: () => ({ accentTheme: null, preference: null }),
  feed: () => [{
    ...FRIEND, id: 'p1', date: '2026-12-01', items: [], weather: null, photo_path: null, created_at: '2026-12-01T10:00:00Z', hearts: 2, hearted: false,
    comments: 0, mine: false,
  }],
  my_shared_days: () => [],
  my_friends: () => [{ ...FRIEND, state: 'friend', since: '2026-11-01T10:00:00Z' }],
  my_activity: () => [],
  activity_unseen: () => 0,
  mark_activity_seen: () => null,
  post_comments: () => [],
  my_category_requests: () => [],
  my_other_apps: () => [],
};

createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost');
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const send = (status: number, body?: unknown) => {
    response.writeHead(status, { ...headers, 'content-type': 'application/json' });
    response.end(body === undefined ? '' : JSON.stringify(body));
  };
  if (request.method === 'OPTIONS') return send(200);
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks);

  const stored = pathname.match(/^\/storage\/v1\/object\/(?:(sign|public|authenticated)\/)?(\w+)(?:\/(.+))?$/);
  if (stored) {
    const [, how, bucket, path] = stored;
    if (request.method === 'POST' && how === 'sign') {
      const { paths } = JSON.parse(raw.toString()) as { paths: string[] };
      return send(200, paths.map((one) => (files.has(`${bucket}/${one}`)
        ? { path: one, error: null, signedURL: `/object/${bucket}/${one}?token=t` } : { path: one, error: 'not found', signedURL: null })));
    }
    const name = `${bucket}/${path}`;
    if (request.method === 'POST') {
      files.set(name, { type: 'image/png', bytes: raw });
      return send(200, { Key: name, Id: name });
    }
    if (request.method === 'DELETE') return send(200, []);
    const file = files.get(name);
    if (!file) return send(404, { message: 'not found' });
    // An upload from a browser comes as a form. The tests only ask whether a file is there.
    response.writeHead(200, { ...headers, 'content-type': file.type });
    return response.end(file.bytes);
  }

  const body = raw.length ? JSON.parse(raw.toString()) : {};
  if (pathname === '/reset') {
    tables = start();
    files = new Map();
    return send(200, {});
  }
  if (pathname === '/auth/v1/token') {
    if ('password' in body && body.password !== 'correct horse') return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    return send(200, newSession());
  }
  if (pathname === '/auth/v1/user') return send(200, PERSON);
  if (pathname === '/auth/v1/logout') return send(204);
  const call = functions[pathname.replace('/rest/v1/rpc/', '')];
  if (call) return send(200, call());

  const name = pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1];
  if (!name) return send(404, { code: 'PGRST202', message: `No ${pathname}` });
  const table = (tables[name] ??= []);
  if (request.method === 'POST') {
    for (const row of [body].flat() as Row[]) table.push({ deleted_at: null, ...row });
    return send(201);
  }
  const fits = (row: Row) => [...searchParams].every(([column, test]) =>
    test === 'is.null' ? row[column] == null : test.startsWith('eq.') ? String(row[column]) === test.slice(3) : true);
  const found = table.filter(fits);
  if (request.method === 'PATCH') for (const row of found) Object.assign(row, body);
  return send(200, found);
}).listen(PORT);
