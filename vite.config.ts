import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { build } from 'vite';
import { defineConfig } from 'vitest/config';

const GAMES = 'play/index.html';
const OWN_PAGES = ['play/clash/index.html', 'play/deck/index.html', 'play/drive/index.html', 'play/camp/index.html'];
const MODEL = ['-base.stl', '-cap.stl', '-pillars.stl', '.scad'];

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
        // Keep the code from closing its own tag. Vite also leaves a gap for files to load early, and here there are none.
        const code = file.type === 'chunk'
          ? `<script type="module">${file.code.replaceAll('</script', '<\\/script').replace(/\b__VITE_PRELOAD__\w*/g, 'void 0')}</script>`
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

/** Offers the 3D model for download next to the website. The files in models/ still have the Slidebit's old name. */
function modelFiles(): Plugin {
  return {
    name: 'model-files',
    apply: 'build',
    generateBundle() {
      for (const part of MODEL) this.emitFile({ type: 'asset', fileName: `Slidebit${part}`, source: readFileSync(`models/Slidestick/Slidestick${part}`) });
    },
  };
}

/**
 * Builds the games page by itself. PixiJS loads parts of itself as it needs them, which
 * can't work from disk, so everything goes in one script. Only a page of its own can do that.
 */
function gamesPage(): Plugin {
  return {
    name: 'games-page',
    apply: 'build',
    async closeBundle() {
      await build({
        configFile: false,
        base: './',
        logLevel: 'warn',
        publicDir: false,
        plugins: [singleFile()],
        build: {
          emptyOutDir: false, modulePreload: { polyfill: false }, chunkSizeWarningLimit: 3000,
          assetsInlineLimit: () => true, // the posters and lettering have to be in there too
          rolldownOptions: { input: GAMES, output: { codeSplitting: false } },
        },
      });
    },
  };
}

/**
 * Portal Clash has lots of pictures, Beat Deck has its music and Street Shift and Boot Camp have a 3D engine, so each is a page of its own. They
 * are built separately, so that they share no files with the games page, which has to be one file.
 */
function ownPages(): Plugin {
  return {
    name: 'own-pages',
    apply: 'build',
    async closeBundle() {
      await build({
        configFile: false,
        base: './',
        logLevel: 'warn',
        publicDir: false,
        build: { emptyOutDir: false, modulePreload: { polyfill: false }, chunkSizeWarningLimit: 900, rollupOptions: { input: OWN_PAGES } },
      });
    },
  };
}

/** Lists everything the games and the website need, so that sw.js can save it for playing offline. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    closeBundle: {
      order: 'post',
      sequential: true, // the games have to be built first
      handler() {
        const skip = /^(_headers|robots\.txt|404\.html|share\.png|sw\.js|Slidebit.*)$|\.DS_Store$/;
        // The record box is too big to save, so its tracks are fetched when somebody picks them.
        const box = readdirSync('assets/deck/box').map((f) => `assets/${f.replace('.m4a', '-')}`);
        const names = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
          .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replace(/^dist\//, '')).filter((n) => !skip.test(n) && !(n.endsWith('.m4a') && box.some((b) => n.includes(b)))).sort();
        for (const page of OWN_PAGES) if (!names.includes(page)) throw new Error(`${page} is missing from the offline files`);
        const worker = readFileSync('src/sw.js', 'utf8'), hash = createHash('sha256').update(worker);
        for (const n of names) hash.update(n).update(readFileSync(`dist/${n}`));
        // Cloudflare sends /play/index.html on to /play/, so ask for the short one.
        const files = names.map((n) => `./${n.replace(/(^|\/)index\.html$/, '$1')}`);
        writeFileSync('dist/sw.js', worker.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', () => JSON.stringify(files)));
      },
    },
  };
}

const relay = {
  '^/link/': { target: 'ws://localhost:8787', ws: true },
  // The relay does this on the website. Here it goes straight there, so that it works without one.
  '^/music/incompetech/': { target: 'https://incompetech.com', changeOrigin: true, rewrite: (path: string) => path.replace('/music/incompetech/', '/music/royalty-free/') },
};

export default defineConfig({
  base: './', // works at the root of a domain, in a folder and from disk
  appType: 'mpa',
  plugins: [modelFiles(), gamesPage(), ownPages(), offline()],
  build: { modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'safety/index.html', '404.html'] } },
  // Linked screens need the relay: run `npm run relay` next to this.
  // Listen on every interface so a tablet on the same network can connect.
  server: { host: true, port: 5173, proxy: relay },
  preview: { host: true, port: 4173, proxy: relay },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
