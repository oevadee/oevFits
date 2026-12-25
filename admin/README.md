# oevFits on the web

The website of oevFits, on the same Vercel address for everyone. Sign in with your oevFits
account and you get Today, Wardrobe, Friends and History, read from what your iPhone synced to
Supabase. Accounts listed in `public.admins` also get **Admin** in the bar (`/admin`): every
account, totals across everyone, and the category requests people send from Settings > Categories.
Anyone else who opens `/admin` is sent back to Today, and the database refuses the admin calls anyway.

Privacy is the same as in the app: row level security gives each person only their own wardrobe and
days, and Friends shows only fit checks that people chose to share. The admin functions
(`admin_*` in `supabase/migrations/20261220130000_admin_panel.sql`) return counts and account
details only, never clothes, outfits, photos or posts.

Run it from the repo root:

```sh
pnpm install && pnpm web
```

It opens http://localhost:5174. (`pnpm admin` still works and starts the same site.)

On Today you can pick what you wear (Wear this, Not for me, Undo) from the suggestions your phone
planned. The site writes the same `outfits` and `wears` rows as the phone (`src/cloud/wear.ts`, after
`src/outfits/storage/store.ts`), each with a newer version, and the phone pulls them like a change
from another phone. Pieces can be added on the web too (Wardrobe → Add a piece: MediaPipe cut-out in the browser, same files and rows as the phone). What you wore can be rated on Today and in History.
What you wore can be shared as a fit check from Today or a day in History (`src/social/share.ts`, after the
app's `src/social/posts/shared.ts`: smaller copies of the cutouts go to the `posts` bucket), and
`/friends/<post>` shows one fit check with its comments, `/friends/<post>/steal` the closest outfit from
your own clothes. The site imports
plain TypeScript from the app's `src/` through the `@/` alias (category names, types); nothing from
React Native.

The look comes from `oev-design-system/web`: its components, and its `--oev-*` variables in `src/styles.css`,
which only lays things out. `TopBar`, `Page`, `Rows` and `Sheet` come from there too, and their links go through `Link` in
`src/router.tsx`, so that unsaved work is asked about first.

Profile and settings (`/profile`, from the picture at the top right) holds the phone's Profile and
Settings: name, username, picture, theme, outfits per day, "Not for me", categories and requests,
occasions, your taste and deleting the account (the same `delete-account` function as the phone). Name, username and
picture belong to the login and are the same in every oev app: `src/cloud/account.ts` reads and saves them with
`my_profile`, `save_profile` and `set_avatar` of oevDB. The account's settings live in its one `profiles` row, which the phone syncs too:
change it only through `src/cloud/profile.ts`. The theme (`src/theme.ts`) belongs to
the login and is the same in every oev app. Reminders, backup and the app icon are phone-only.

Pieces are edited, put in the laundry, archived and deleted on the web as well (`src/pieces` and
`src/cloud/editPiece.ts`, after `src/wardrobe/storage/store.ts`). Only the changed fields are written.

To make someone else an admin, add their user id in the Supabase SQL editor:

```sql
insert into public.admins (user_id) values ('<their auth.users id>');
```

Approving a category request only marks it approved and tells the person it is coming in an update.
The category itself is added to the app in code (`src/wardrobe/types.ts` and `src/wardrobe/categories.ts`).

## Hosting

Hosted on Vercel (free Hobby plan). `vercel.json` holds the build settings and sends every path to
`index.html`, so `/wardrobe` or `/admin` work when opened directly. The Vercel project only needs
**Root Directory** set to `admin`. Every merge to master redeploys it.
