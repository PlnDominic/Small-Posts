# Small Poles 1.0 privacy disclosures

Policy at https://small-poles.vercel.app/privacy.html. Google Play account deletion link at https://small-poles.vercel.app/privacy.html#delete. Support goes to support@ecstasytechnologies.com.

## App Store Connect and Google Play Data safety

Select data collection. The game uses data for app functionality, including account management, multiplayer and troubleshooting. No cross-app tracking, data sales, advertising profiles or third-party advertising SDKs were found in the game. Account data is linked even though the first match is available as a guest.

| Data and use | Apple category and linkage | Google Play category and treatment |
| --- | --- | --- |
| Email for registration, verification and recovery | Contact Info → Email Address, linked | Personal info → Email address, required for continued connected play |
| Supabase account identifier for authentication and saves | Identifiers → User ID, linked | Personal info → User IDs, required for account services |
| Progress, results, XP, practice and preferences | Usage Data → Gameplay Content and Product Interaction, linked when synced | App activity → App interactions and Other actions, cloud sync with account |
| Custom squad names and avatar choices | User Content → Other User Content, linked when synced | App activity → Other user-generated content, optional. Private match hosts send squad names to invited players |
| Support address, message and voluntary attachments sent through external email | Contact Info → Email Address and User Content → Customer Support, linked to the sender | Personal info → Email address and Messages → Emails, optional customer support. Confirm external-email scope in the console |
| Failure messages, stacks, build, browser, screen size and match setup | Diagnostics → Crash Data and Other Diagnostic Data, no intentional account link | App info and performance → Crash logs and Diagnostics, optional, troubleshooting |
| IP addresses, connection details and temporary match codes | Other Data, plus Device ID if used as a persistent identifier. Confirm provider logging and linkage | Device or other IDs for network identifiers retained by services, multiplayer and abuse prevention |

Account credentials go to Supabase over HTTPS. Gmail delivers account messages. Vercel handles hosting, temporary matchmaking records and diagnostics. Cloudflare assists connections and relays matches. Friend-code connections can reveal network addresses to the other device. Random matches require a relay. No precise location permission, contacts, microphone, camera or payment data is needed.

The policy's "Who receives data" list names the same services: Supabase, Vercel, Google (Gmail), Cloudflare, the support email provider, and the app stores. The app has no analytics, advertising or tracking library. The daily reminder is a local notification: no push token, nothing collected. Sharing goes through the phone's share sheet to an app the player picks.

## Retention and review

- Account deletion is under Account → Delete my account → Yes, delete everything. It removes the account and save. Provider backups age out separately. Offline local data can also be cleared on the device.
- Daily cleanup targets reports older than 90 days and abandoned connection records older than one day. Reports can be disabled under Settings → Controls.
- Confirm production log retention, transport encryption, account deletion requests by email and provider terms before certifying. Declare sharing where applicable. Only apply Play's service-provider or user-initiated transfer exceptions when the actual processing qualifies. Check whether authentication logs link network identifiers to accounts. Review native SDK disclosures against each signed binary.
