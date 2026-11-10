# chiikabu.moe

source for [chiikabu.moe](https://chiikabu.moe).

a static site (vite + anime.js) dressed up as a windows vista desktop, plus a small worker in `worker/` that keeps the status, now list and log live, tracks x followers, runs the admin panel at `/admin` and in telegram, and passes notes and drawings on to telegram.

```sh
npm install
npm run dev
npm test
```

page text defaults live in `src/lib/content.js`. worker setup is at the top of `worker/wrangler.toml`.
