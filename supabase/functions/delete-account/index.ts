// Deletes the account that calls it, with every photo and row. The tables go with the user, as their
// user_id references auth.users on delete cascade. Photos have no such link, so they go first.
import { createClient } from 'npm:@supabase/supabase-js@2';

/** Garment photos, the copies in shared posts, and profile pictures. */
const BUCKETS = ['garments', 'posts', 'avatars'];
const PAGE = 1000;

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const key = (JSON.parse(keys) as Record<string, string>).default;
    if (key) return key;
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { error: 'signed-out' });

  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return reply(401, { error: 'signed-out' });
  const userId = data.user.id;

  let removed = 0;
  for (const name of BUCKETS) {
    // Every file under <user id>/, folder by folder. A folder has no id.
    const bucket = admin.storage.from(name);
    const files: string[] = [];
    const folders = [userId];
    while (folders.length > 0) {
      const folder = folders.pop()!;
      for (let offset = 0; ; offset += PAGE) {
        const { data: entries, error: listError } = await bucket.list(folder, { limit: PAGE, offset });
        if (listError) return reply(500, { error: 'storage' });
        for (const entry of entries) {
          const path = `${folder}/${entry.name}`;
          if (entry.id === null) folders.push(path);
          else files.push(path);
        }
        if (entries.length < PAGE) break;
      }
    }
    for (let start = 0; start < files.length; start += PAGE) {
      const { error: removeError } = await bucket.remove(files.slice(start, start + PAGE));
      if (removeError) return reply(500, { error: 'storage' });
    }
    removed += files.length;
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return reply(500, { error: 'auth' });
  return reply(200, { deleted: true, photos: removed });
});
