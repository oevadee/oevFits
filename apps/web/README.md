# oevFits on the web

The website of oevFits, on the same Vercel address for everyone. Sign in with your oevFits
account and you get Today, Wardrobe, Friends and History, read from what your iPhone synced to
Supabase. The folder is still called `admin`, but the site has no admin page: accounts, totals and the
category requests that people send are in [oevAdmin](https://github.com/oevadee/oevAdmin), for every oev app.

Privacy is the same as in the app: row level security gives each person only their own wardrobe and
days, and Friends shows only fit checks that people chose to share.

Run it from the repo root:

```sh
pnpm install && pnpm web
```

It opens http://localhost:5174. (`pnpm admin` still works and starts the same site.) It talks to the live
Supabase project, unless `admin/.env.local` names another one: see `.env.example`.

It is a Next.js site (App Router). The session is only in the browser, so the server sends a loading screen, and
a page is a small file in `src/app/` that shows a client component. `src/Site.tsx` asks for the sign-in around all of them.

`pnpm test:web` builds the site and opens it in Chromium, against a stand-in for Supabase (`e2e/server.mts`). It
checks every page for accessibility, and cuts a piece out of a photo with the real model, which it downloads.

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

The look comes from `oev-design-system/web`: its components, and its `--oev-*` variables in `src/app/app.css`,
which only lays things out. `TopBar`, `Page`, `Rows` and `Sheet` come from there too, and their links go through `Link` in
`src/router.tsx`, so that unsaved work is asked about first (`src/leaveGuard.ts`, also when going back).

Profile and settings (`/profile`, from the picture at the top right) holds the phone's Profile and
Settings: name, username, picture, theme, outfits per day, "Not for me", categories and requests,
occasions, your taste and deleting the account (the same `delete-account` function as the phone). Name, username and
picture belong to the login and are the same in every oev app: `src/cloud/account.ts` reads and saves them with
`my_profile`, `save_profile` and `set_avatar` of oevDB. The account's settings live in its one `profiles` row, which the phone syncs too:
change it only through `src/cloud/profile.ts`. The theme (`src/Theme.tsx`) belongs to
the login and is the same in every oev app. Reminders, backup and the app icon are phone-only.

Pieces are edited, put in the laundry, archived and deleted on the web as well (`src/pieces` and
`src/cloud/editPiece.ts`, after `src/wardrobe/storage/store.ts`). Only the changed fields are written.

Approving a category request in oevAdmin only marks it approved and tells the person it is coming in an update.
The category itself is added to the app in code (`src/wardrobe/types.ts` and `src/wardrobe/categories.ts`).

## Hosting

Hosted on Vercel (free Hobby plan). `vercel.json` holds the build settings. The Vercel project only needs
**Root Directory** set to `admin`. Every merge to master redeploys it.
