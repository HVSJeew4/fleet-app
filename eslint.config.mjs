import next from 'eslint-config-next';
import tseslint from 'typescript-eslint';

/**
 * Change 001-foundation-auth-shell / T13.
 *
 * eslint-config-next 16 exports a flat-config array directly, so it is spread
 * here rather than bridged through `FlatCompat`. The compat path throws
 * "Converting circular structure to JSON" against this version — the bridge is
 * for eslintrc-era configs, and this is not one.
 *
 * CLAUDE.md rule 9 says "no `any`". Acceptance criterion AC-13 greps for it;
 * these rules are what stop it being written in the first place.
 */
export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'next-env.d.ts',
      'supabase/**',
    ],
  },

  ...next,

  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // CLAUDE.md rule 9.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': 'allow-with-description' },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  {
    // CLAUDE.md rule 6 / NFR-02: the service-role client is server-only.
    // lib/supabase/admin.ts is its single permitted home, enforced by AC-11.
    files: ['app/**/*.tsx', 'components/**/*.tsx', 'features/**/components/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/lib/supabase/admin',
              message:
                'The service-role client is server-only (CLAUDE.md rule 6). Use @/lib/supabase/server.',
            },
          ],
        },
      ],
    },
  },

  {
    files: ['**/*.test.ts', '**/*.test.tsx', 'tests/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },
);
