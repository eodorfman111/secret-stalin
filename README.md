# Secret Stalin

Multiplayer Secret Stalin for phones at the same table, with an optional shared Table Board for an iPad or TV.

Create a room, share the 6-letter code, and play. Pull up and hold to peek at your secret role. The host can add bots in the lobby.

Liberals try to enact five Liberal policies or execute Stalin. Fascists try to enact six Fascist policies, or elect Stalin as Premier after three Fascist policies.

## License

Inspired by the classic social deduction ruleset, licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). This project is a retheme for phones: a server-authoritative rules engine, optional spectator board, reconnect, and lobby bots. It is released under the same license and is not for commercial use.

## Local development

```bash
npm install
npm run dev
```

The app uses Postgres when `DATABASE_URL` is set. Locally it stores rooms in `.pglite/`.

```bash
npm test
npm run build
```

## One-device edition

Open ios/Game.html in a desktop browser for an offline game. Enter one name for bots, or separate names with commas and pass the device. Each turn is private until the next player opens it. This relies on players respecting the handoff screen. A reload ends the local match. Music starts on first interaction and remembers the mute setting.

For the multiplayer web app use npm ci and npm run dev. Each player uses a different device or browser profile. The shared board uses the same room code. The server still manages separate-device games. No server is included inside the iOS app.

## iPhone and iPad

Open ios/SecretStalin.xcodeproj in Xcode on a Mac. The current HTML bundle is included. For changes, run npm ci then npm run bundle:ios from the repository root. Select your Apple development team and check the proposed bundle ID com.leodorfman.secretstalin before building. Test on an iPhone, especially sound, background privacy and rotation. For TestFlight, create the matching App Store Connect record, archive for iOS, validate and upload through Organizer. Use individual email invitations for private testing.

This source project is unsigned. No App Store Connect record or cloud build was created. The configured app opens the hosted game in WKWebView. Offline play uses the bundled copy if initial navigation fails. Relaunch to retry online.

## Verification

Based on eodorfman111/secret-stalin commit 0918f54f9f66c99cff0d9bd5693efc0dbf7a7025. All 22 Node tests passed. A separate five-player PGlite room with a spectator reached victory and Chrome played a local match with music enabled, restarted and passed five private handoffs. Windows tests used cached dependencies, including PGlite 0.3.16. Full locked install, Next production build and Apple compilation were not verified. The local type check lacked @types/pg.

## Manual GitHub Actions build

Deploy the root Next app with PostgreSQL DATABASE_URL and npm start (runs migrations). Set GitHub repository variable GAME_URL to the public HTTPS origin. The workflow rebuilds the offline bundle and configures the server address. Upload requires that URL. Run Actions > iOS build > Run workflow on main with the upload checkbox off for an unsigned compilation check.

Before opting into upload, restrict the testflight environment to main and require approval where available. Store APPLE_TEAM_ID, ASC_ISSUER_ID, ASC_KEY_ID and ASC_PRIVATE_KEY (the multiline .p8 file contents) as environment secrets only. Use a team API key with access to the app and automatic provisioning. Apple may require additional signing permissions. Never commit credentials. Run again with upload selected only when ready. Upload does not submit for public release or start external testing. This workflow has not yet run on macOS.
