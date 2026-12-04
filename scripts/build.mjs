import { build } from 'esbuild'
import { cp, mkdir } from 'node:fs/promises'

await Promise.all([
  build({
    entryPoints: { index: 'src/main/index.ts' },
    outdir: 'dist/main',
    outExtension: { '.js': '.cjs' },
    platform: 'node',
    target: 'node24',
    bundle: true,
    packages: 'external',
  }),
  build({
    entryPoints: { index: 'src/preload/index.ts' },
    outdir: 'dist/preload',
    outExtension: { '.js': '.cjs' },
    platform: 'node',
    target: 'node24',
    bundle: true,
    external: ['electron'],
  }),
  mkdir('dist/resources', { recursive: true }).then(() => Promise.all([
    cp('database/schema.sql', 'dist/resources/schema.sql'),
    cp('assets/brand/app-icon-32.png', 'dist/resources/app-icon-32.png'),
    cp('assets/brand/tray-icon-32.png', 'dist/resources/tray-icon-32.png'),
    cp('assets/brand/app-icon.ico', 'dist/resources/app-icon.ico'),
  ])),
  mkdir('dist/main', { recursive:true }).then(() => cp('src/main/backup-worker.cjs','dist/main/backup-worker.cjs')),
])
