import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zremote.xbox',
  appName: 'Z-Remote',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // In standalone mode, we load local dist. In hybrid mode, server URL is set via Preferences.
    // No external server by default.
  },
  android: {
    backgroundColor: '#0a0a0a',
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: true
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0a0a0a',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0a0a0a',
      overlaysWebView: false
    },
    KeepAwake: {
      // keep screen on while controlling Xbox
    },
    Haptics: {}
  }
};

export default config;
