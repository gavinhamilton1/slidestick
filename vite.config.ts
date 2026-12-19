import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Puts the script and styles inside index.html. Browsers refuse to load them as
 * separate files from disk, and this way the build is one file to copy anywhere.
 */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('index.html is missing from the build');
      let html = String(page.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file === page) continue;
        const isScript = file.type === 'chunk';
        if (!isScript && !name.endsWith('.css')) throw new Error(`Cannot put ${name} inside index.html`);
        const tag = html.split('\n').find((l) => l.includes(name));
        if (!tag) throw new Error(`${name} is not used by index.html`);
        // Keep the code from closing its own tag.
        const code = isScript
          ? `<script type="module">${file.code.replaceAll('</script', '<\\/script')}</script>`
          : `<style>${String(file.source)}</style>`;
        html = html.replace(tag, () => code);
        delete bundle[name];
      }
      page.source = html;
    },
  };
}

export default defineConfig({
  plugins: [singleFile()],
  // Listen on every interface so a tablet on the same network can connect.
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
