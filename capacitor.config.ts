import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.myuniverse.app',
  appName: '我的宇宙',
  webDir: 'dist',
  backgroundColor: '#03040a',
  android: {
    backgroundColor: '#03040a',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'LIGHT',
      backgroundColor: '#03040a',
    },
  },
}

export default config
