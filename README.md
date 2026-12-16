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

1. Run `npm install`, then `npm run prebuild`.
2. Open `ios/oevFits.xcworkspace` in Xcode.
3. Go to **Xcode > Settings > Accounts** and add your Apple ID.
4. Select the **oevFits** target, open **Signing & Capabilities**, tick **Automatically manage signing** and choose your Personal Team. If the bundle ID is taken, change `ios.bundleIdentifier` in `app.json` and run `npm run prebuild` again.
5. On the iPhone, turn on **Settings > Privacy & Security > Developer Mode**, then restart it.
6. Run `npm run ios:release` and pick your iPhone. This version works without the Mac.
7. If iOS blocks the first launch, trust your Apple ID in **Settings > General > VPN & Device Management**.

`npm run prebuild` regenerates `ios/`, so you may need to choose your team again afterwards.

For development with live reload, run `npm run ios` instead.

## The weekly reinstall

On a free Apple account the app stops opening after 7 days. Run `npm run ios:release` again to renew it.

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
