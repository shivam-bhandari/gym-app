import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Lists every file in a folder, recursively, as paths relative to it. */
function listFiles(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, root) : [relative(root, full).split('\\').join('/')];
  });
}

/**
 * Emits sw.js at build time with a precache list of every built file, so the
 * whole app works offline after the first visit. The cache name is a hash of
 * the build output, so each deploy replaces the old cache.
 */
function serviceWorker(): Plugin {
  let publicDir = 'public';
  return {
    name: 'precache-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const files = new Set<string>(['./', './index.html']);
      for (const [name, item] of Object.entries(bundle)) {
        if (name.endsWith('.map')) continue;
        files.add(`./${name}`);
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      for (const name of listFiles(publicDir)) {
        if (name.startsWith('.')) continue;
        files.add(`./${name}`);
        hash.update(name);
        hash.update(readFileSync(join(publicDir, name)));
      }
      const version = hash.digest('hex').slice(0, 12);
      const source = readFileSync('src/sw-template.js', 'utf8')
        .replace('__CACHE_NAME__', `gym-${version}`)
        .replace('__PRECACHE__', JSON.stringify([...files], null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
});
