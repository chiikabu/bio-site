# chiikabu.moe

source for [chiikabu.moe](https://chiikabu.moe).

a static site (vite + anime.js) on github pages, plus a small cloudflare worker in `worker/` that keeps the status, now list and log live, runs the admin panel at `/admin`, and passes notes and drawings on to telegram.

```sh
npm install
npm run dev
npm test
```

page text defaults live in `src/lib/content.js`. worker setup is at the top of `worker/wrangler.toml`.
