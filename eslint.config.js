// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  {
    // Onigi Reader has its own ESLint run (reader/eslint.config.js).
    ignores: ['dist/*', '.expo/*', '.etl-cache/*', 'reader/*', 'prototypes/*'],
  },
  {
    files: ['**/__tests__/**'],
    languageOptions: { globals: { ...globals.jest, ...globals.node } },
  },
  {
    // Shared with Onigi Reader on the PC (docs/pc-reader.md 6.4): no React, React Native or Expo here, so the
    // same code runs in the browser extension. The phone-only files are the ignores.
    files: ['utils/**/*.ts', 'services/srs/**/*.ts', 'services/db/**/*.ts', 'types/**/*.ts', 'constants/colors.ts'],
    ignores: [
      '**/__tests__/**',
      'utils/speech.ts',
      'services/db/database.ts',
      'services/db/backupFiles.ts',
      'services/db/startup.ts',
      'services/db/fsrsParameterLoading.ts',
      'services/db/legacyImport.ts',
      'services/db/index.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-native', 'react-native/*', 'expo', 'expo-*', '@expo/*'],
              message: 'Shared code runs in Onigi Reader too: keep React Native and Expo in the phone-only files.',
            },
          ],
        },
      ],
    },
  },
]);
