import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Plugin } from 'vite';

export function offline(): Plugin {
  return {
    name: 'workouts-offline',
    apply: 'build',
    enforce: 'post',
    writeBundle(options, bundle) {
      const dir = options.dir!;
      const html = readFileSync(resolve(dir, 'index.html'), 'utf8');
      const assets = Object.keys(bundle).filter((name) =>
        name.startsWith('assets/')
      );
      const worker = readFileSync(resolve('plugins/worker.js'), 'utf8');
      writeFileSync(
        resolve(dir, 'sw.js'),
        'const build=' + JSON.stringify({ html, assets }) + ';\n' + worker
      );
    },
  };
}
