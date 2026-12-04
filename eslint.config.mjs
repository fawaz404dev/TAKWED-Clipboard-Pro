import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist/**', 'release/**', 'native/build/**', 'test-results/**'] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['scripts/*.cjs'],
    languageOptions: { globals: { require:'readonly', __dirname:'readonly', process:'readonly', console:'readonly', setTimeout:'readonly', clearTimeout:'readonly', Blob:'readonly' } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['scripts/*.mjs'],
    languageOptions: { globals: { process:'readonly', console:'readonly', fetch:'readonly', URL:'readonly', AbortSignal:'readonly' } },
  },
)
