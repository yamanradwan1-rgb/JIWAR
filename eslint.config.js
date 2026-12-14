import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', 'build/office/assets/index-*.js', 'build/guest/assets/index-*.js', 'node_modules', 'test-results', 'playwright-report', 'docs', '.deploy/**', '.wrangler/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['cloudflare/_worker.js'], languageOptions: { globals: globals.worker } },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  }
);
