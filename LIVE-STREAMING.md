# Egg Arcade live streaming setup

## Current architecture

- `mobile/` is the native Expo broadcaster for Android and iOS.
- The website includes both a public live directory/viewer and a browser broadcaster for camera/microphone or screen share.
- Both broadcaster clients offer 720p HD and 1080p Full HD presets, with estimated bitrate caps; actual quality depends on capture hardware and network.
- Supabase Auth identifies publishers; the `live_streams` table stores public live metadata.
- The `live-session` Edge Function verifies publishers and issues short-lived, room-scoped LiveKit tokens. It never places LiveKit API secrets in a client.
- The separate Supabase project `egg-arcade-live` was created for this feature. The older project was not modified.

The dedicated Supabase project `egg-arcade-live` is active, the `live-session` Edge Function is deployed (version 2), the one-active-live-per-owner index is applied, and the three LiveKit secret names are present. Local client `.env` files contain only the public Supabase key and are excluded from Git. A request to `live-session` reached the function and returned the expected not-found response for a nonexistent stream; this confirms Supabase access and secret presence, but is not an end-to-end LiveKit publish test. The web production build and mobile TypeScript checks pass. Browser publishing and 720p/1080p controls are implemented; they still need a real-device/browser transmission test. This sandbox has no Android SDK for a native build. iOS screen sharing still needs a ReplayKit Broadcast Upload Extension. The full existing web test suite currently has 36 failures out of 119 tests; the two targeted shop/release-state suites pass (7 tests).

## Configure the web and mobile clients

1. Copy the root `.env.example` to `.env.local` for the website.
2. Copy `mobile/.env.example` to `mobile/.env` for the native broadcaster.
3. Keep the Supabase publishable key in these client files; never put a Supabase service-role key or LiveKit API secret in a client or commit them to Git.

## Configure LiveKit Cloud

Create a LiveKit Cloud project and set these secrets in the Supabase project `egg-arcade-live` under **Edge Functions → Secrets**:

- `LIVEKIT_URL` — the project's `wss://...` URL
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

The Edge Function converts the URL to HTTPS for server-side room management and returns the WebSocket URL to clients. Do not send the API secret in chat or commit it to the repository.

## Run the clients

Use Node.js 22.13 or newer for the current Expo SDK. Expo Go is not enough because LiveKit uses native WebRTC modules.

```sh
npm ci
npm run build
cd mobile
npm ci
npx expo prebuild
npx expo run:android
# On macOS with Xcode configured:
npx expo run:ios
```

## Native capture limitations

- Android screen capture uses Android MediaProjection and a foreground service; the Expo LiveKit config plugin is enabled for it.
- iOS camera/microphone publishing is scaffolded. Full device/game screen capture on iOS needs a ReplayKit Broadcast Upload Extension and App Group, followed by a signed physical-device build. That extension is not yet included, so iOS screen streaming must not be presented as available yet.
- Actual cross-device streaming cannot be verified until LiveKit secrets are configured and both clients are run on physical devices or suitable development builds.

## Prototype/security note

Supabase Auth is used for publishers. Public viewers receive subscribe-only tokens for active streams. The chat and other social data in the existing web app are still local and are not part of this streaming integration.
