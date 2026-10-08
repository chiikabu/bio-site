import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { config } from './src/config.js';
import { DEFAULT_CONTENT, DEFAULT_LOG } from './src/lib/content.js';
import { renderBio, renderLinks, renderNow, renderFeatured, renderProjects, renderLog } from './src/lib/render.js';

const root = fileURLToPath(new URL('.', import.meta.url));

// the default content gets baked into index.html, so the page is complete before any js runs
// (and for search engines / link previews). the live content from the api replaces it after.
const slots = {
  bio: () => renderBio(DEFAULT_CONTENT.bio),
  links: () => renderLinks(DEFAULT_CONTENT.links),
  now: () => renderNow(DEFAULT_CONTENT.now),
  featured: () => renderFeatured(DEFAULT_CONTENT.featured, { owner: config.github }),
  projects: () => renderProjects(DEFAULT_CONTENT.projects),
  log: () => renderLog(DEFAULT_LOG, { timeZone: config.timezone }),
};

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: `${root}index.html`,
        admin: `${root}admin/index.html`,
      },
    },
  },
  plugins: [
    {
      name: 'bake-default-content',
      transformIndexHtml(html) {
        return html.replace(/<!--@(\w+)-->/g, (m, key) => (slots[key] ? slots[key]() : m));
      },
    },
  ],
});
