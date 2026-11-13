// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Everything after dist is unused starter-template code that can be deleted.
    ignores: [
      'dist/*',
      'server/*',
      'android/*',
      'src/components/animated-icon*',
      'src/components/app-tabs*',
      'src/components/external-link.tsx',
      'src/components/hint-row.tsx',
      'src/components/themed-*.tsx',
      'src/components/web-badge.tsx',
      'src/components/ui/*',
      'src/constants/*',
      'src/hooks/*',
    ],
  },
]);
