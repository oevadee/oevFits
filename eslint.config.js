// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Generated, or copied from another place.
    ignores: [
      '**/ios/**', '**/dist/**', '**/.next/**', '**/next-env.d.ts', '**/public/vendor/**', '**/playwright-report/**', '**/test-results/**',
      'drizzle/**', 'supabase/**', 'packages/core/src/database.ts',
    ],
  },
  {
    rules: {
      // TypeScript checks every import already, and knows the `@/` of each app.
      'import/no-unresolved': 'off',
      // The apps load in effects, and show that they do.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  {
    files: ['**/__tests__/**', '**/__mocks__/**', '**/testing/**', '**/*.test.{ts,tsx}'],
    rules: {
      // jest.mock factories are hoisted above imports, so they have to require() what they use.
      '@typescript-eslint/no-require-imports': 'off',
      // A test component may hand what it got to the test.
      'react-hooks/globals': 'off',
      'react-hooks/immutability': 'off',
    },
  },
]);
