# Small Poles on a phone

A React Native (Expo) app that carries the whole game inside it, so it plays without a connection.
It adds a sideways lock, a screen that stays on and a buzz on shots, passes, tackles and goals.

## Try it on an iPhone from a Windows PC (free)

1. Install Node.js (the LTS version) on the PC.
2. On the iPhone, install **Expo Go** from the App Store and sign in with a free Expo account.
3. On the PC, in this `mobile` folder:
   - `npm install`
   - `npx expo login` (the same account)
   - `npx expo start`
4. With the phone on the same Wi-Fi, scan the code with the iPhone camera.

The PC has to stay on while you play this way.

## After changing the game

`npm install` in the repo root once, then `npm run game` here.

## Putting it in the App Store

Needs a paid Apple Developer account (99 US dollars a year). Apple can reject an app that is
mostly a website, so more should be made native before sending it in.

## Offline release checks

Run these from the repository root with Python Playwright and Chromium installed. Rebuild the bundle first if the source changed.

```sh
node mobile/scripts/build-game.mjs
python3 scripts/check-offline.py
EGL_PLATFORM=surfaceless LIBGL_ALWAYS_SOFTWARE=1 python3 scripts/check-offline.py --webgl
```

Both checks supply only the HTML embedded in game.ts at the same base URL as the app, block other requests and assert that Chromium is offline. Both start a match after the guest limit, tap Pass, wait for the match clock to change and open Pause. The fallback check also opens the tutorial, skips it, pauses and resumes, changes the theme and checks it after a reload. The WebGL check starts with Fast graphics and an existing guest record.

These checks exercise the bundled page. Before shipping, cold-start signed iOS and Android builds in airplane mode, finish a match, restart the app and check saved progress. Repeat after signing in and going offline. Reconnect and verify that sync retains the latest local progress. Online matchmaking, email, cloud sync and additional downloadable models require a connection.
