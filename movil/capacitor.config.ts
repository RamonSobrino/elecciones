import type { CapacitorConfig } from '@capacitor/cli';

// Con CAP_DEV=1 (npm run sync:dev) el WebView admite llamar a un servidor http:// (solo desarrollo).
const desarrollo = process.env['CAP_DEV'] === '1';

const config: CapacitorConfig = {
  appId: 'es.interventores.movil',
  appName: 'Interventores',
  webDir: 'dist/movil',
  android: { allowMixedContent: desarrollo },
};

export default config;
