import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { build } from 'vite';
import { defineConfig } from 'vitest/config';

const GAMES = 'play/index.html';
const MODEL = ['Slidestick-base.stl', 'Slidestick-cap.stl', 'Slidestick-pillars.stl', 'Slidestick.scad'];

/**
 * Puts the games' script and styles inside their page. Browsers refuse to load
 * them as separate files from disk, and this way the games are one file to copy
 * anywhere. The website's own pages are left as they are.
 */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle[GAMES];
      if (page?.type !== 'asset') throw new Error(`${GAMES} is missing from the build`);
      let html = String(page.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type !== 'chunk' && !name.endsWith('.css')) continue;
        const tag = html.split('\n').find((l) => /<script|rel="stylesheet"/.test(l) && l.includes(name));
        if (!tag) continue;
        if (file.type === 'chunk' && file.imports.length > 0) throw new Error(`${name} needs other files`);
        // Keep the code from closing its own tag.
        const code = file.type === 'chunk'
          ? `<script type="module">${file.code.replaceAll('</script', '<\\/script')}</script>`
          : `<style>${String(file.source)}</style>`;
        html = html.replace(tag, () => code);
        delete bundle[name];
      }
      const icon = readFileSync('site/img/mascot.svg').toString('base64');
      html = html.replace(/(<link rel="icon"[^>]*href=")[^"]+/, `$1data:image/svg+xml;base64,${icon}`);
      if (/<script[^>]+src=|rel="(stylesheet|modulepreload)"/.test(html)) {
        throw new Error('The games page still loads other files');
      }
      page.source = html;
    },
  };
}

/** Offers the 3D model for download next to the website. */
function modelFiles(): Plugin {
  return {
    name: 'model-files',
    apply: 'build',
    generateBundle() {
      for (const fileName of MODEL) this.emitFile({ type: 'asset', fileName, source: readFileSync(fileName) });
    },
  };
}

/**
 * Portal Clash uses PixiJS and lots of pictures, so it is a page of its own. It is
 * built separately, so that it shares no files with the games page, which has to be one file.
 */
function clashPage(): Plugin {
  return {
    name: 'clash-page',
    apply: 'build',
    async closeBundle() {
      await build({
        configFile: false,
        base: './',
        logLevel: 'warn',
        publicDir: false,
        build: { emptyOutDir: false, modulePreload: { polyfill: false }, chunkSizeWarningLimit: 900, rollupOptions: { input: 'play/clash/index.html' } },
      });
    },
  };
}

const relay = { '^/link/': { target: 'ws://localhost:8787', ws: true } };

export default defineConfig({
  base: './', // works at the root of a domain, in a folder and from disk
  appType: 'mpa',
  plugins: [singleFile(), modelFiles(), clashPage()],
  build: { modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', GAMES, 'safety/index.html', '404.html'] } },
  // Linked screens need the relay: run `npm run relay` next to this.
  // Listen on every interface so a tablet on the same network can connect.
  server: { host: true, port: 5173, proxy: relay },
  preview: { host: true, port: 4173, proxy: relay },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
