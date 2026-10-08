# chiikabu.moe

my page. dark by default, with a light mode toggle (it remembers your pick).

- **github**: contribution dots, recent activity, repos, and live stats + commits for the-browsing-of-isaac
- **telegram**: visitors can write a note or draw a doodle and it lands in my telegram (once the relay below is set up). i can also set a status line on the page by messaging my bot
- **clock**: my time in pacific. hover it to see how far ahead/behind you are
- [anime.js](https://animejs.com) v4 for the small stuff (the theme icon morph, the dots filling in, kabu), doodle pad by [perfect-freehand](https://github.com/steveruizok/perfect-freehand)

kabu the turnip lives in the footer. poke it.

## running it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # -> dist/
```

## changing stuff

- **words** are all in `index.html`
- **usernames, timezone, avatar, relay url** are in `src/config.js`
- **looks** are in `src/style.css`. both themes' colors are at the top
- **japanese text**: the page ships a tiny cut of the Yomogi font with only the characters it uses. if you add new japanese text, re-cut it (instructions at the top of `scripts/subset-jp-font.py`). without that the new characters still show up, just in a fallback font
- **og.jpg** in `public/` is the link preview image (a screenshot of the header). retake it if the header changes

## deploying (github pages)

`.github/workflows/deploy.yml` builds and deploys on every push to `main`, and again every 6 hours to refresh the github data.

1. repo **settings → pages → source: github actions**
2. same page, **custom domain**: `chiikabu.moe` (`public/CNAME` already says so)
3. at the domain registrar, point the apex at github:
   - `A` records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `AAAA` records: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - optional `CNAME` for `www` → `chiikabu.github.io`
4. once the certificate is issued, tick **enforce https**

### how the github data works

github's public api allows 60 requests an hour per visitor ip without a token, so the page doesn't lean on it:

1. ci runs `npm run snapshot` (with the workflow's own token) and bakes `data/github.json` into the site
2. the page shows that right away, and only asks the live api if the snapshot is over 30 minutes old
3. live results are cached in the visitor's browser for 10 minutes
4. if everything fails, the cards say so and link to github

## telegram relay (optional, but it's the fun part)

without it, the note box just opens telegram with the message typed out. with it, notes and doodles get delivered by a bot, and you get the status line. it's a small cloudflare worker in `worker/` (free plan is plenty).

1. talk to [@BotFather](https://t.me/BotFather), `/newbot`, keep the token it gives you
2. deploy the worker:

   ```sh
   cd worker
   npx wrangler login
   npx wrangler kv namespace create RELAY      # paste the id into wrangler.toml
   npx wrangler secret put BOT_TOKEN           # from botfather
   npx wrangler secret put WEBHOOK_SECRET      # make up a long random string
   npx wrangler secret put OWNER_CHAT_ID       # put 0 for now, fixed in step 4
   npx wrangler deploy                         # prints https://chiikabu-relay.<you>.workers.dev
   ```

3. open `https://chiikabu-relay.<you>.workers.dev/setup?key=<WEBHOOK_SECRET>` once. it hooks the bot up to the worker
4. message your bot `/start`. it replies with your chat id. run `npx wrangler secret put OWNER_CHAT_ID` again with that number
5. in the github repo: **settings → secrets and variables → actions → variables**, add `RELAY_URL` = the workers.dev url. push (or re-run the deploy workflow)

then, from your telegram:

- `/status fighting the audio host layer again` shows that on the sticky note
- `/status` tells you what it says right now
- `/clear` removes it

spam brakes: one note per minute per ip, 100 a day total (`MAX_PER_DAY` in `wrangler.toml`), only `ALLOWED_ORIGINS` can post, and a hidden honeypot field. `node worker/test.mjs` runs the worker's tests offline.

## credits

fonts: Zen Maru Gothic, IBM Plex Mono and a tiny cut of Yomogi for the japanese (all SIL Open Font License, via fontsource / google fonts; Yomogi's license is in `src/fonts/`). profile picture comes straight from github. kabu is a hand-drawn svg.
