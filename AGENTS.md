# oevFits

iPhone wardrobe app. Expo SDK 58, TypeScript, iOS 17+. Offline first.

- Expo APIs change every release. Check `node_modules/<package>/build/*.d.ts` or https://docs.expo.dev/versions/v58.0.0/ before using one.
- Use pnpm, never npm or yarn. Add Expo packages with `pnpm expo install`.
- `ios/` is generated. Never edit or commit it; change `app.json` or the local module instead.
- Routes live in `src/app/`. The Swift module lives in `modules/garment-cutout/`.
- Colours come from `useTheme()`. Never hard-code one in a screen. Dark is the default theme.
- Never change `headerShown` on a modal after it opens: that remounts the screen and loses its state. Use `StepHeader`. Cover new modal flows in `src/navigation/modals.test.tsx`, which runs the real navigator.
- Store file paths relative to the document directory. The app's folder moves on reinstall.
- "Show others" must reach every combination of the clothes there are before one comes back. Two outfits are the same only when every garment is, headwear and socks included. `src/outfits/today/__tests__/everyCombination.test.ts` guards this: never loosen it, and add each new slot or rule to it.
- Name branches after what they deliver, with a type: `feat/daily-outfits`, `fix/camera-rotation`. No phase numbers.
- Write commit messages as Conventional Commits (`feat:`, `fix:`, `chore:` ...). A commitlint hook rejects others.
- Before finishing: `pnpm typecheck && pnpm test`. The Husky hooks also run them on commit and push.
