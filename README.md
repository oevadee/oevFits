# oevFits

A personal iPhone wardrobe app: photograph your clothes, get daily outfit suggestions, rate what you wore.

It works offline; only the forecast and the optional cloud sync need the internet. What it does now:

- **Today**: three to five outfits that fit the weather, with one sentence on why. Wear one, turn one down, or ask for others.
- **Wardrobe**: a guided camera with an outline per category, browsing and swiping by category, and editing. Menswear and womenswear categories, including dresses, skirts, tights, heels and handbags; switch off the ones you never wear in **Settings > Categories**.
- **History**: every day you wore an outfit, with the weather and your rating.
- **Backup**: export everything to one file, and restore it on this or another iPhone.
- **Cloud sync**: keeps a copy in your own Supabase project, so a new phone gets everything back. Optional.

## Folders

- `apps/mobile/`: the iPhone app (Expo).
- `apps/web/`: the website (Next.js). See its [README](apps/web/README.md).
- `packages/core/`: the rules, types and words that both share.

Run every command below from the root.

## What you need

- A Mac with Xcode 26.4 or newer
- Node 26 (`nvm install`, then `nvm use`)
- pnpm 11 (`npm install -g pnpm@11`)
- CocoaPods (`brew install cocoapods`)
- An iPhone on iOS 27 or newer, with a cable

## Install on your iPhone

1. Run `pnpm install`.
2. In Xcode, open **Settings > Accounts** and add your Apple ID. Select it, choose **Manage Certificates**, then **+ > Apple Development**.
3. Connect the iPhone by cable and trust the Mac. Turn on **Settings > Privacy & Security > Developer Mode** and restart the phone. The switch may only appear after Xcode has seen the phone.
4. Run `pnpm ios:release` and pick your iPhone. This version works without the Mac.
5. If iOS blocks the first launch, trust your Apple ID in **Settings > General > VPN & Device Management**.

If Apple says the bundle ID is taken, change `ios.bundleIdentifier` in `apps/mobile/app.json` before you add any clothes. Keep it the same from then on.

For development with live reload, run `pnpm ios`, then `pnpm start` next time.

## The weekly reinstall

On a free Apple account the app stops opening after 7 days. Connect the iPhone and run `pnpm ios:release` again to renew it.

Use that command rather than a plain `expo run:ios`. It regenerates `apps/mobile/ios/` first, and Expo only asks Apple for a new profile when no team is saved in the project.

**Do not delete the app first. Deleting it erases its data.** Keep the same bundle ID and team every time.

## Add your clothes

1. Pick a category and line the garment up with the outline.
2. Use a plain surface in a contrasting colour, in even light, shooting straight down.
3. Tap **Save and add another** to stay in the same category.
4. The app evens out the light and lifts shadows. Compare **Original**, **Soft light** and **Studio light** under the photo. For clothes you added before, open **Edit** and tap **Improve light**.
5. Go to **Settings > Export backup** after every batch. Without [cloud sync](#cloud-sync) the phone holds the only copy. **Restore from backup** in the same place brings it back and deletes nothing.

## Get outfits for the day

1. Add at least a top and a bottom, or a dress, and one pair of shoes. Layers make cold days possible. A dress takes a layer and a jacket over it, a skirt or dress gets tights below 15°C when you have some, and a handbag joins the outfits as an extra, like a cap.
2. On **Today**, choose **Use the forecast** and pick your city or your rough location. Or say how it feels outside.
3. Swipe, then tap **Wear this**. **Not for me** means that look never comes back.

4. To keep something in every outfit, lock it in: long-press it on an outfit, tap **Lock in** on its page in the wardrobe, or tap **Lock in a garment** above the outfits. One per kind, so locking other shoes moves the lock, and locking a dress moves a locked top and bottom. Tap its chip to unlock it.

5. Dress differently for work, sport or going out? Turn on **Settings > Occasions**. Tag clothes with one or more occasions in the garment form, then pick today's occasion above the outfits. **All** uses every garment; any other occasion uses only the clothes tagged with it, plus what is locked in. The wardrobe filter has **Untagged** to find clothes that still need a tag. Today's occasion goes back to All each morning.

A look you wore rests for 14 days when there is enough else to wear. Weather data comes from [Open-Meteo](https://open-meteo.com/).

## Rate what you wore

1. From 17:00 **Today** shows **Rate it**. Missed it? The next day asks about yesterday, or open the day in **History**.
2. Give look, feel and comfort 1 to 5, and say whether you were too cold or too hot. You can change or remove a rating later.
3. Turn on reminders in **Settings > Reminders on this iPhone**: one in the morning, and one in the evening on days you have not rated. Both are off at first, and nothing is sent over the internet.

From your ratings the app learns which garments you like, which ones you like together, and how warmly you need to dress. It uses this for the next outfits it makes. Outfits already shown today stay.

## Cloud sync

Without these steps the app works the same, and shows nothing about sync. With them, the app asks to sign in before anything else, and works offline after that. Your name, username, photo and theme are the same in every oev app. The categories, the occasions switch, the number of outfits and what is locked in follow the account to a new phone. A new account starts with a short onboarding: a name and username, a preset (Menswear, Womenswear or Everything), the categories, occasions, the weather, reminders and the first clothes. Every step can be skipped.

1. The database is in [oevDB](https://github.com/oevadee/oevDB), which oevPets and oevBody use too. One account works in all of them. Follow its README to put it into a Supabase project. Every change to the database goes there: `supabase/` in this repository is only the history up to December 2026.
   **Settings > Account > Delete account** uses its function `delete-account`. It deletes what oevFits has, and the login only when no other app uses it.
2. Under **Authentication**, turn off new sign-ups. Then go to **Users > Add user**, enter your email and a password, and tick **Auto Confirm User**.
3. Copy `apps/mobile/.env.example` to `apps/mobile/.env.local` and fill in the two public values from the **Connect** button. Never put a secret key there: everything in that file ends up inside the app.
4. Rebuild with `pnpm ios:release`. Do this after every change to it.
5. In the app, go to **Settings > Account** and sign in.
6. For **Forgot password?** and sign-up emails, set your own sender under **Authentication > Emails > SMTP Settings**. The built-in one only writes to members of your Supabase team, twice an hour. Under **Authentication > URL Configuration**, make the address of the web app the **Site URL** and add it to **Redirect URLs**: the links in those emails open there. The app's copy of that address is `WEB_URL` in `src/sync/cloud.ts`.

A free project pauses after about a week without use. Nothing is lost on the phone: resume the project at supabase.com, then tap **Sync now**.

## Good to know

Background removal does not run in the iOS simulator. The simulator uses a stand-in shape so you can still work on screens.

## Check your changes

```sh
pnpm check
```

Git hooks run these for you. Each commit checks that the message follows [Conventional Commits](https://www.conventionalcommits.org) (`feat: add rain filter`, `fix(camera): keep rotation`). Each push runs `pnpm check`: the type check, ESLint and every test.
