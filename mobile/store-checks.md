# Apple rejection checks, 1 January 2027

Checked by reading the code and the store files. Nothing here has been run on a signed build or a real phone.

| Check | State |
| --- | --- |
| No outside checkout for digital goods | Nothing is sold |
| Sign in with Apple wherever Google sign-in exists | Email only, so not needed |
| Account deletion inside the app | Account, then Delete my account |
| More than a wrapped website (4.2) | **Risk.** The game is a web page inside the app. It does ship inside the app and play offline, with a native opening screen, landscape lock, screen kept on, haptics, the phone's share sheet and an optional daily reminder. No Game Center or native menus |
| Required sign-up (5.1.1) | **Risk.** The first match is open; after it, connected players must register. This is the owner's choice |
| Working review login | Owner creates it and puts it in App Review Information |
| Works on iPad | Switched on (`supportsTablet`). Not tried on an iPad |
| Screenshots match the app | Captured from the bundled game on 31 December 2026. Compare with the signed build |
| No "coming soon" screens | None found |
| Privacy and support links | Both pages opened on the live site on 1 January 2027. In the app they open in the phone's browser (not tried on a device) |
| Privacy policy names every service | Supabase, Vercel, Gmail (including support mail), Cloudflare, app stores |
| Report button where users comment | There are no comments or chat |
| Restore purchases, marked paid features | Nothing is sold |

## Steps only the owner can do

1. Join the Apple Developer Program (99 US dollars a year). For Android, a Google Play account (25 US dollars once).
2. Make a review account in the game and confirm its email.
3. In `mobile`: `npm install`, `npx eas-cli login`, then `npx eas-cli build -p ios --profile production`.
4. `npx eas-cli submit -p ios`, then try the build in TestFlight on an iPhone and an iPad: offline start, sign up, delete account, both links.
5. In App Store Connect, paste `store-listing.md`, upload `store-artwork`, answer `privacy-disclosures.md` and `age-ratings.md`, and press Submit.
