import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.spoty.music',
  appName: 'Spoty',
  webDir: 'dist',
  backgroundColor: '#000000',
  server: {
    iosScheme: 'https',
    hostname: 'spoty.local',
    allowNavigation: [
      '*.youtube.com',
      'youtube.com',
      '*.googlevideo.com',
      '*.ytimg.com',
      '*.audius.co',
      '*.deezer.com',
      '*.apple.com',
      '*.mzstatic.com',
      'archive.org',
      '*.archive.org',
      'lrclib.net',
      'musicbrainz.org',
      '*.radio-browser.info',
      '*',
    ],
  },
  ios: {
    contentInset: 'never',
    allowsLinkPreview: false,
    backgroundColor: '#000000',
    preferredContentMode: 'mobile',
  },
};

export default config;
