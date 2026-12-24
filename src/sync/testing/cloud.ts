/** Test helpers only. Never import this from app code. */

type Json = Record<string, unknown>;
export type Request = { method: string; url: string; headers: Record<string, string>; body: string };
export type Answer = { status: number; body: string };
/** What goes wrong with a request: no connection, an answer that gets lost, or an answer by a proxy. */
export type Fault = 'lost-request' | 'lost-answer' | Answer | null;

export class NetworkError extends TypeError {}

const isText = (value: unknown) => typeof value === 'string' && !value.includes('\u0000');
const isInteger = (value: unknown) => Number.isSafeInteger(value);
const isBetween = (low: number, high: number) => (value: unknown) => isInteger(value) && Number(value) >= low && Number(value) <= high;
const isBoolean = (value: unknown) => typeof value === 'boolean';
const isNumber = (value: unknown) => typeof value === 'number';
const isDay = (value: unknown) => isText(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const isPresent = (value: unknown) => value !== null && value !== undefined;
const isOneOf = (...allowed: string[]) => (value: unknown) => allowed.includes(String(value));
const isAny = () => true;

const BASE = {
  id: (value: unknown) => isText(value) && value !== '',
  created_at: isInteger, updated_at: isInteger, deleted_at: (value: unknown) => value === null || isInteger(value),
};
/** The columns and checks of supabase/migrations. */
const TABLES: Record<string, Record<string, (value: unknown) => boolean>> = {
  garments: {
    ...BASE, name: isText, category: isText, seasons: isPresent, warmth: isBetween(1, 5), pattern: isText,
    colors: isPresent, rain_ok: isBoolean, occasions: isPresent, status: isText, note: isText,
  },
  garment_photos: {
    ...BASE, garment_id: isText, cutout_path: isText, thumbnail_path: isText, original_path: isText,
    width: isBetween(1, 2 ** 31 - 1), height: isBetween(1, 2 ** 31 - 1),
  },
  outfits: {
    ...BASE, date: isDay, position: isInteger, outcome: isOneOf('shown', 'chosen', 'rejected'), score: isNumber,
    breakdown: isPresent, rare: isBoolean, items: Array.isArray,
  },
  wears: { ...BASE, date: isDay, outfit_id: isText, weather: isAny },
  profiles: {
    ...BASE, id: (value: unknown) => value === 'me', display_name: isText,
    outfit_count: (value: unknown) => value === null || isBetween(3, 5)(value), locked: Array.isArray,
    categories: (value: unknown) => value === null || Array.isArray(value), occasions_enabled: isBoolean,
  },
  ratings: {
    ...BASE, wear_id: isText, look: isBetween(1, 5), feel: isBetween(1, 5), comfort: isBetween(1, 5),
    warmth: isOneOf('cold', 'right', 'hot'), note: isText,
  },
};

const DEFAULTS: Record<string, Json> = { profiles: { display_name: '' } };

/** jsonb keeps no order of keys: it sorts them by length, then by name. */
function toJsonb(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toJsonb);
  if (typeof value !== 'object' || value === null) return value;
  const keys = Object.keys(value).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  return Object.fromEntries(keys.map((key) => [key, toJsonb((value as Json)[key])]));
}

const greatest = (row: Json) => Math.max(Number(row.updated_at), Number(row.deleted_at ?? 0));
const answer = (status: number, body: unknown = ''): Answer => ({ status, body: body === '' ? '' : JSON.stringify(body) });
/** Storage puts the real status into the body, as text, and answers 400. */
const refuse = (statusCode: string, error: string, message: string) => answer(400, { statusCode, error, message });

/** Auth, PostgREST and Storage in memory, at the level of HTTP. */
export class FakeCloud {
  readonly users = new Map([['me@example.com', { id: 'user-1', password: 'secret' }], ['other@example.com', { id: 'user-2', password: 'secret' }]]);
  /** By table, then by user and id. */
  readonly tables = new Map(Object.keys(TABLES).map((name) => [name, new Map<string, Json>()]));
  readonly objects = new Map<string, Buffer>();
  readonly log: string[] = [];
  /** Where the links in the emails for a new password lead. */
  readonly resetLinks: string[] = [];
  readonly refreshTokens = new Map<string, string>();
  /** The token that each one was exchanged for. An answer may get lost, so asking again gives a new one. */
  private readonly exchanged = new Map<string, string>();
  tokens = new Map<string, { userId: string; expiresAt: number }>();
  now = () => Date.now();
  fault: (request: Request) => Fault | Promise<Fault> = () => null;
  hasRoom = true;
  private rev = 0;
  private count = 0;

  rows(table: string, userId = 'user-1'): Json[] {
    return [...(this.tables.get(table)?.values() ?? [])].filter((row) => row.user_id === userId);
  }

  /** Writes a row as another phone would, or a broken one that no check has seen. */
  put(table: string, row: Json, userId = 'user-1', rev?: number): void {
    this.tables.get(table)?.set(`${userId}/${row.id}`, { deleted_at: null, ...row, user_id: userId, rev: rev ?? ++this.rev });
  }

  expireTokens(): void {
    this.tokens.clear();
  }

  async send(request: Request): Promise<Answer> {
    const fault = await this.fault(request);
    if (fault === 'lost-request') throw new NetworkError('Network request failed');
    if (fault !== null && fault !== 'lost-answer') return fault;
    const result = this.handle(request);
    this.log.push(`${request.method} ${new URL(request.url).pathname} ${result.status}`);
    if (fault === 'lost-answer') throw new NetworkError('Network request failed');
    return result;
  }

  private handle(request: Request): Answer {
    const url = new URL(request.url);
    if (request.headers.apikey !== 'key') return answer(401, { message: 'Invalid API key' });
    if (url.pathname.startsWith('/auth/v1/')) return this.auth(url, request);
    const token = this.tokens.get((request.headers.authorization ?? '').replace('Bearer ', ''));
    const userId = token && token.expiresAt > this.now() ? token.userId : null;
    if (url.pathname === '/functions/v1/delete-account') {
      if (!userId) return answer(401, { code: 401, message: 'Invalid JWT' });
      return this.deleteAccount(userId);
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      if (!userId) return answer(401, { code: 'PGRST303', message: 'JWT expired' });
      return this.rest(url, request, userId);
    }
    if (!userId) return refuse('403', 'Unauthorized', '"exp" claim timestamp check failed');
    return this.storage(url, request, userId);
  }

  private auth(url: URL, { body }: Request): Answer {
    if (url.pathname.endsWith('/logout')) return answer(204);
    if (url.pathname.endsWith('/recover')) {
      this.resetLinks.push(url.searchParams.get('redirect_to') ?? '');
      return answer(200, {});
    }
    const { email = '', password, refresh_token: refreshToken = '' } = JSON.parse(body) as Record<string, string>;
    let owner: string;
    if (url.searchParams.get('grant_type') === 'password') {
      if (this.users.get(email)?.password !== password) {
        return answer(400, { code: 'invalid_credentials', message: 'Invalid login credentials' });
      }
      owner = email;
    } else {
      const successor = this.exchanged.get(refreshToken);
      const known = this.refreshTokens.get(successor && this.refreshTokens.has(successor) ? successor : refreshToken);
      if (!known) return answer(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' });
      for (const used of [refreshToken, successor ?? '']) this.refreshTokens.delete(used);
      this.exchanged.set(refreshToken, `refresh-${this.count + 1}`);
      owner = known;
    }
    const userId = this.users.get(owner)?.id ?? '';
    const accessToken = `access-${++this.count}`;
    const nextRefresh = `refresh-${this.count}`;
    this.tokens.set(accessToken, { userId, expiresAt: this.now() + 3_600_000 });
    this.refreshTokens.set(nextRefresh, owner);
    return answer(200, {
      access_token: accessToken, refresh_token: nextRefresh, token_type: 'bearer', expires_in: 3600,
      expires_at: Math.round(this.now() / 1000) + 3600,
      user: { id: userId, email: owner },
    });
  }

  private rest(url: URL, request: Request, userId: string): Answer {
    const name = url.pathname.split('/').pop() ?? '';
    const table = this.tables.get(name);
    const checks = TABLES[name];
    if (!table || !checks) return answer(404, { code: 'PGRST205', message: 'Could not find the table' });
    if (request.method === 'GET') {
      const after = Number(url.searchParams.get('rev')?.replace('gt.', '') ?? 0);
      if (url.searchParams.get('order') !== 'rev.asc') throw new Error('Pages need an order');
      const rows = this.rows(name, userId).filter((row) => Number(row.rev) > after);
      rows.sort((a, b) => Number(a.rev) - Number(b.rev));
      return answer(200, rows.slice(0, Number(url.searchParams.get('limit') ?? 1000)));
    }
    if (request.method !== 'POST' || url.searchParams.get('on_conflict') !== 'user_id,id') throw new Error('Not an upsert');
    if (!request.headers.prefer?.includes('resolution=merge-duplicates')) throw new Error('Not an upsert');
    // Minimal is what PostgREST does when nobody asks.
    if (request.headers.prefer.includes('return=representation')) throw new Error('Asks for the rows');
    const rows = JSON.parse(request.body) as Json[];
    for (const row of rows) {
      // A column that is left out gets its default in a new row, and stays as it is in an old one.
      const checked = { ...DEFAULTS[name], ...row };
      const unknown = Object.keys(row).find((column) => !checks[column]);
      if (unknown) return answer(400, { code: 'PGRST204', message: `Could not find the '${unknown}' column` });
      const wrong = Object.keys(checks).find((column) => !checks[column]?.(checked[column]));
      if (wrong) return answer(400, { code: '23514', message: `violates check constraint on ${wrong}` });
    }
    if (new Set(rows.map(({ id }) => id)).size < rows.length) {
      return answer(500, { code: '21000', message: 'ON CONFLICT DO UPDATE command cannot affect row a second time' });
    }
    for (const row of rows) {
      const key = `${userId}/${row.id}`;
      const old = table.get(key);
      if (old && greatest(row) <= greatest(old)) continue;
      table.set(key, { ...DEFAULTS[name], ...old, ...(toJsonb(row) as Json), user_id: userId, rev: ++this.rev });
    }
    return answer(201);
  }

  /** As supabase/functions/delete-account: photos, then the user, and every row with it. */
  private deleteAccount(userId: string): Answer {
    for (const name of [...this.objects.keys()]) if (name.startsWith(`${userId}/`)) this.objects.delete(name);
    for (const table of this.tables.values()) {
      for (const [key, row] of [...table]) if (row.user_id === userId) table.delete(key);
    }
    for (const [email, user] of [...this.users]) if (user.id === userId) this.users.delete(email);
    for (const [token, owner] of [...this.tokens]) if (owner.userId === userId) this.tokens.delete(token);
    return answer(200, { deleted: true });
  }

  private storage(url: URL, request: Request, userId: string): Answer {
    const path = decodeURIComponent(url.pathname.replace('/storage/v1/object/', ''));
    const isOwn = (name: string) => name.split('/')[0] === userId;
    if (path === 'list/garments') {
      const { prefix } = JSON.parse(request.body) as { prefix: string };
      const names = [...this.objects.keys()].filter((name) => isOwn(name) && name.startsWith(`${prefix}/`));
      return answer(200, names.map((name) => ({ name: name.slice(prefix.length + 1) })));
    }
    if (request.method === 'DELETE') {
      const { prefixes } = JSON.parse(request.body) as { prefixes: string[] };
      const found = prefixes.filter((name) => isOwn(name) && this.objects.delete(name));
      return answer(200, found.map((name) => ({ name })));
    }
    const name = path.replace('garments/', '');
    if (request.method === 'GET') {
      const object = isOwn(name) ? this.objects.get(name) : undefined;
      return object ? { status: 200, body: object.toString('latin1') } : refuse('404', 'not_found', 'Object not found');
    }
    if (!isOwn(name)) return refuse('403', 'Unauthorized', 'new row violates row-level security policy');
    if (!['image/webp', 'image/png', 'image/jpeg'].includes(request.headers['content-type'] ?? '')) {
      return refuse('415', 'invalid_mime_type', 'mime type is not supported');
    }
    if (request.body.length > 10_485_760) {
      return refuse('413', 'Payload too large', 'The object exceeded the maximum allowed size');
    }
    if (this.objects.has(name)) return refuse('409', 'Duplicate', 'The resource already exists');
    if (!this.hasRoom) return answer(402, { statusCode: '402', error: 'Restricted', message: 'exceed_storage_size_quota' });
    this.objects.set(name, Buffer.from(request.body, 'latin1'));
    return answer(200, { Key: `garments/${name}` });
  }
}
