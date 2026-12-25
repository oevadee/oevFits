# oevFits

Wardrobe app: an iPhone app (Expo SDK 58, iOS 27+, offline first) and a website (Next.js App Router), in TypeScript.

- `apps/mobile/` is the iPhone app. Paths below that start with `src/` or `modules/`, and `@/`, are in it.
- `packages/core/` holds the rules, types and words that both apps share, imported as `@oevfits/core/<file>`. It never imports React, React Native, Expo or the phone's database.
- Expo APIs change every release. Check `node_modules/<package>/build/*.d.ts` or https://docs.expo.dev/versions/v58.0.0/ before using one.
- Use pnpm, never npm or yarn. Add Expo packages with `pnpm expo install` in `apps/mobile`.
- `apps/mobile/ios/` is generated. Never edit or commit it; change `apps/mobile/app.json` or the local module instead.
- Routes live in `src/app/`. The Swift module lives in `modules/garment-cutout/`.
- The design comes from [oevDesignSystem](https://github.com/oevadee/oevDesignSystem), shared with Adi's other apps. Read `node_modules/oev-design-system/GUIDE.md` before any UI work. Import its parts through `@/components` and `@/theme`, which add what only clothes need. Change a shared component there, not here.
- Colours come from `useTheme()`. Never hard-code one in a screen. Dark is the default theme.
- Never change `headerShown` on a modal after it opens: that remounts the screen and loses its state. Use `StepHeader`. Cover new modal flows in `src/navigation/modals.test.tsx`, which runs the real navigator.
- The database belongs to [oevDB](https://github.com/oevadee/oevDB), shared with Adi's other apps. Never add a migration or a server function here.
- `apps/web/` is the website, with `oev-design-system/web`. What it shares with the iPhone app comes from `packages/core`, never from `apps/mobile`. Next.js changes often: check `node_modules/next/dist/docs/` before using an API from memory.
- Store file paths relative to the document directory. The app's folder moves on reinstall.
- "Show others" must reach every combination of the clothes there are before one comes back. Two outfits are the same only when every garment is, headwear and socks included. `src/outfits/today/__tests__/everyCombination.test.ts` guards this: never loosen it, and add each new slot or rule to it.

## Commits and branches

The same in every oev repository, apart from the scopes and the last line. Change it in all of them.

- Conventional Commits: `type(scope): summary`. The scope is the part that changed, such as `web`, `wardrobe` or `deps`. commitlint checks them on every commit and pull request.
- One commit is one idea, with its test. Say why in the body when the subject does not make it obvious.
- The default branch is `master`.
- Name a branch after what it delivers: `feat/<name>`, `fix/<name>`, `refactor/<name>`, `docs/<name>`, `chore/<name>`. Never `claude/…`.
- One branch and pull request per topic, always from the latest `master`.
- Before finishing: `pnpm check` (typecheck, lint, tests). The Husky hook runs it on every push.
