#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ANDROID="$ROOT/client/android"
PLUGIN_SOURCE="$ROOT/capacitor-plugins/com/zremote/xbox/NativeXboxPlugin.java"
JAVA_DIR="$ANDROID/app/src/main/java/com/zremote/xbox"
MANIFEST="$ANDROID/app/src/main/AndroidManifest.xml"

if [[ ! -f "$MANIFEST" ]]; then
  echo "AndroidManifest.xml not found. Run npx cap add android first." >&2
  exit 1
fi
mkdir -p "$JAVA_DIR"
cp "$PLUGIN_SOURCE" "$JAVA_DIR/NativeXboxPlugin.java"
cat > "$JAVA_DIR/MainActivity.java" <<'JAVA'
package com.zremote.xbox;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeXboxPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
JAVA

python3 - "$MANIFEST" <<'PY'
import sys
from pathlib import Path
path = Path(sys.argv[1])
text = path.read_text()
permissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.CHANGE_WIFI_MULTICAST_STATE',
    'android.permission.VIBRATE',
]
for permission in permissions:
    entry = f'<uses-permission android:name="{permission}" />'
    if entry not in text:
        marker = '<application'
        if marker not in text:
            raise SystemExit('Android manifest has no <application> element')
        text = text.replace(marker, f'    {entry}\n    {marker}', 1)
if 'android:usesCleartextTraffic=' not in text:
    import re
    text, count = re.subn(r'<application(?=\s|>)', '<application android:usesCleartextTraffic="true"', text, count=1)
    if count != 1:
        raise SystemExit('Could not configure cleartext HTTP for user-provided server URLs')
path.write_text(text)
PY

echo "Installed and registered NativeXbox Capacitor plugin."
