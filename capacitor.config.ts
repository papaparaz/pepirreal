import type { CapacitorConfig } from '@capacitor/cli'

// Pepirreal for Android and iPhone: the same web app (dist/) inside a native shell.
// irealb:// and irealbook:// links open in the app (see native/README.md).
const config: CapacitorConfig = {
  appId: 'com.xaxiksi.pepirreal',
  appName: 'Pepirreal',
  webDir: 'dist',
  backgroundColor: '#1e1e1e',
}

export default config
