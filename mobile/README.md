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
