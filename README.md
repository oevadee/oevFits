# oevFits

A personal iPhone wardrobe app: photograph your clothes, get daily outfit suggestions, rate what you wore.

**Current stage: phase 0.** The app is a small "cutout lab" that answers two questions before the real app gets built:

1. Does on-device background removal work well enough on real clothes? Goal: at least 80% of 20 to 30 garments are worth keeping.
2. Does the app's data survive the weekly reinstall that a free Apple account needs?

## What you need

- A Mac with Xcode 26.4 or newer
- Node 24.3 or newer (`nvm use`)
- CocoaPods (`brew install cocoapods`)
- An iPhone on iOS 17 or newer, with a cable

## Install on your iPhone

1. Run `npm install`.
2. In Xcode, open **Settings > Accounts** and add your Apple ID. Select it, choose **Manage Certificates**, then **+ > Apple Development**.
3. Connect the iPhone by cable and trust the Mac. Turn on **Settings > Privacy & Security > Developer Mode** and restart the phone. The switch may only appear after Xcode has seen the phone.
4. Run `npm run ios:release` and pick your iPhone. This version works without the Mac.
5. If iOS blocks the first launch, trust your Apple ID in **Settings > General > VPN & Device Management**.

If Apple says the bundle ID is taken, change `ios.bundleIdentifier` in `app.json` before you add any clothes. Keep it the same from then on.

For development with live reload, run `npm run ios`, then `npm start` next time.

## The weekly reinstall

On a free Apple account the app stops opening after 7 days. Connect the iPhone and run `npm run ios:release` again to renew it.

Use that command rather than a plain `expo run:ios`. It regenerates `ios/` first, and Expo only asks Apple for a new profile when no team is saved in the project.

**Do not delete the app first. Deleting it erases its data.** Keep the same bundle ID and team every time.

## Run the phase 0 test

1. Add 20 to 30 garments. Include white on a light surface, black, patterned, on a hanger, and shoes.
2. Mark each cutout as keep, needs fixing or reject.
3. Check the score on the main screen.
4. After 7 days, reinstall over the app and open **Settings**. Your garments should all be there with no missing files.

Background removal does not run in the iOS simulator. The simulator uses a stand-in shape so you can still work on screens.

## Check your changes

```sh
npm run typecheck
npm test
```
