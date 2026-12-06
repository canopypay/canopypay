import js from '@eslint/js';
import nextVitals from 'eslint-config-next/core-web-vitals';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
Shared strict ESLint configuration for every TypeScript package in the workspace.
Type-aware rules read each package's own tsconfig through the project service.
*/
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/out/**',
      '**/cache/**',
      '**/broadcast/**',
      '**/.ponder/**',
      '**/ponder-env.d.ts',
      '**/generated/**',
      '**/next-env.d.ts',
      'docs/**',
      'reports/**',
      'research_notes/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  sonarjs.configs.recommended,
  unicorn.configs.recommended,
  {
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { 'simple-import-sort': simpleImportSort },
    rules: {
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error', 'info'] }],
      // Abbreviations such as "args" and "env" are the established names in this domain.
      'unicorn/name-replacements': 'off',
      // JSDoc blocks keep their leading asterisks.
      'unicorn/no-asterisk-prefix-in-documentation-comments': 'off',
      // One-line doc comments are the house style for short descriptions.
      'unicorn/single-line-block-comment-style': 'off',
      // `test()` from node:test returns a promise the runner owns.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { allowForKnownSafeCalls: [{ from: 'package', package: 'node:test', name: 'test' }] },
      ],
      // `null` is what viem and JSON return; converting everywhere adds noise.
      'unicorn/no-null': 'off',
    },
  },
  // React, hooks, accessibility and Next.js rules for the apps.
  ...nextVitals.map((config) => ({ ...config, files: ['apps/**/*.{ts,tsx}'] })),
  {
    files: ['apps/**/*.{ts,tsx}'],
    settings: { next: { rootDir: 'apps/*/' } },
  },
  {
    files: ['**/*.tsx'],
    rules: {
      // A component's return type is always JSX; spelling it out adds nothing.
      '@typescript-eslint/explicit-function-return-type': 'off',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
);
