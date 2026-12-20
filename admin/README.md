# oevFits admin

A web page for the oevFits admin: every account, totals across everyone, and the category requests
people send from Settings > Categories. It never sees anyone's clothes, outfits, photos or posts. The
database functions it calls (`admin_*` in `supabase/migrations/20261220130000_admin_panel.sql`) return
counts and account details only, and only to accounts listed in `public.admins`.

Run it from the repo root:

```sh
pnpm install && pnpm admin
```

It opens http://localhost:5174. Sign in with your oevFits email and password.

To make someone else an admin, add their user id in the Supabase SQL editor:

```sql
insert into public.admins (user_id) values ('<their auth.users id>');
```

Approving a request only marks it approved and tells the person it is coming in an update. The
category itself is added to the app in code (`src/wardrobe/types.ts` and `src/wardrobe/categories.ts`).

## Hosting

It is hosted on Vercel (free Hobby plan). `vercel.json` holds the build settings, so the project only
needs **Root Directory** set to `admin`. Every merge to master redeploys it. The page is public, but
without an admin account it shows nothing: the database refuses everyone else.
