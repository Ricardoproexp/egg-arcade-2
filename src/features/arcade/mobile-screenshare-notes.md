# Native mobile live capture

The broadcaster is a separate Expo development-build app because Expo Go cannot load LiveKit's native WebRTC code. Camera and microphone publishing use the LiveKit React Native SDK. Android screen capture uses MediaProjection and requires the foreground-service permission. Full-device iOS capture requires a ReplayKit Broadcast Upload Extension and an App Group; the Expo LiveKit plugin alone does not create that extension. Do not claim iOS screen broadcast is ready until the extension is generated, signed and tested on a physical device.

The current browser app is the viewer/feed. LiveKit credentials belong only in Supabase Edge Function secrets. The Supabase publishable key may be included in mobile/web client configuration; never include the LiveKit API secret or Supabase service-role key in the app or repository.
