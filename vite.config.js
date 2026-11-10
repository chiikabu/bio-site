import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './src/config.js';
import { DEFAULT_CONTENT, DEFAULT_LOG } from './src/lib/content.js';
import { renderBio, renderLinks, renderNow, renderFiles, renderPreviews, renderLog, renderTip } from './src/lib/render.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const owner = { owner: config.github };

const slots = {
  icons: () => readFileSync(`${root}src/desktop/icons.svg`, 'utf8').trim(),
  bio: () => renderBio(DEFAULT_CONTENT.bio),
  links: () => renderLinks(DEFAULT_CONTENT.links),
  now: () => renderNow(DEFAULT_CONTENT.now),
  files: () => renderFiles(DEFAULT_CONTENT, owner),
  previews: () => renderPreviews(DEFAULT_CONTENT, owner),
  log: () => renderLog(DEFAULT_LOG, { timeZone: config.timezone }),
  tip: () => renderTip(DEFAULT_CONTENT.xmr),
};

const fillSlots = (html) => html.replace(/\{\{(\w+)\}\}/g, (placeholder, name) => (slots[name] ? slots[name]() : placeholder));

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: `${root}index.html`,
        admin: `${root}admin/index.html`,
      },
    },
  },
  plugins: [{ name: 'bake-default-content', transformIndexHtml: fillSlots }],
});
