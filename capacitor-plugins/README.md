# NativeXbox Capacitor plugin (Android Direct mode)

The Android plugin implements direct SmartGlass over UDP port 5050 without a Node server:

- SmartGlass discovery (`DD00`/`DD01`) by broadcast, subnet probes, or a specified IP.
- Anonymous Xbox connection handshake using the console discovery certificate, P-256 ECDH, the SmartGlass salt derivation, AES-128-CBC, and HMAC-SHA256.
- Encrypted core messages, channel negotiation for SystemInput, SystemMedia, and SystemText, and acknowledgements.
- Gamepad buttons/held buttons, analog sticks and triggers, media commands, system text input/submit/cancel, disconnect, and power-off.

## How Android builds include it

`client/scripts/install-native-plugin.sh` copies this source into the generated Android app, registers it from `MainActivity`, and adds the Wi-Fi/network permissions. Both APK workflows run that script after `npx cap add android` and before `npx cap sync android`. When adding a new build workflow, preserve that order.

Direct connection requires the phone and Xbox to share a non-isolated Wi-Fi network. Enable Xbox remote features and permit connections from any device. Xbox policies or firmware that disallow anonymous SmartGlass connections will reject the handshake; the plugin reports the returned reason and does not silently route Direct mode through a server.

TV infrared controls are not part of the SmartGlass Wi-Fi protocol and are not implemented by this plugin. They remain available only if a configured server provides them.
