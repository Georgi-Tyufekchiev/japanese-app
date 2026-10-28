// Home Screen and Lock Screen widgets (WidgetKit, SwiftUI). Generated into the Xcode project by
// @bacons/apple-targets during `expo prebuild`; only built in the IPA workflow, never in Expo Go.
// The app writes a small JSON snapshot into the shared App Group (modules/kanji-widget) and the
// widget reads it; see docs/widgets.md.

/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'KanjiWidgets',
  displayName: 'KanjiApp',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit'],
  // Same tokens as constants/theme.ts.
  colors: {
    paper: { light: '#F7F3EC', dark: '#14120F' },
    ink: { light: '#22201C', dark: '#F3EEE6' },
    inkSoft: { light: '#6F685E', dark: '#A39A8D' },
    indigo: { light: '#3E63DD', dark: '#5B7CF0' },
    sage: { light: '#30A46C', dark: '#30A46C' },
    amber: { light: '#C27C0E', dark: '#FFB224' },
  },
  // Tama and Yuki, drawn by the app's own components: `npm run widget:art` (scripts/widget-art). Bright colours
  // for the Home Screen (in dark mode too), white masks (lock-*) for the Lock Screen, where the basket and Yuki
  // are one picture (lock-home-*).
  images: Object.fromEntries(
    [
      ...['tama-asleep', 'tama-waiting', 'tama-back', 'tama-road', 'yuki', 'yuki-road'],
      ...['tama-asleep', 'tama-waiting', 'tama-back', 'tama-road', 'yuki-road', 'home-asleep', 'home-waiting', 'home-back'].map(
        (name) => `lock-${name}`,
      ),
    ].map((name) => [name, { '3x': `./art/${name}.png` }]),
  ),
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
