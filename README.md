# chiikabu.moe

my page. dark by default, light mode behind the toggle (it remembers).

- **now / log / status**: short things that change often. edit them in the admin panel or straight from telegram, and every open tab picks them up within about 30 seconds, no reload
- **projects**: a featured project with live stars, languages and latest commits, a few more projects, and *elsewhere*: pull requests i got merged into other people's repos
- **activity**: a year of contributions as dots, plus recent public github events
- **say hi**: visitors can write a note or draw something (with a caption). the bot sends it to me as a photo, with a reply button when they leave their @, and it's in the admin inbox too
- **clock**: my time in pacific. hover it to see how far ahead/behind you are

[anime.js](https://animejs.com) v4 handles the motion (the fade-in, the theme icon morph, the dots, things sliding in when they update), [perfect-freehand](https://github.com/steveruizok/perfect-freehand) the doodle pad.

## running it

```sh
npm install
npm run dev        # http://localhost:5173, and /admin/
npm run build      # -> dist/
node worker/test.mjs
```

## how it fits together

```
github pages (static site, built by .github/workflows/deploy.yml)
   │  polls /state every 30s, /github every 5 min (only while the tab is visible)
   ▼
cloudflare worker (worker/)  ──  KV: content, log, status, inbox
   │                         ──  github api (with a token, cached for everyone)
   ▼
telegram bot  (notes come in, commands go out, login codes)
```

the site works without the worker too: it shows the default content baked in at build time and talks to github directly (with a snapshot ci refreshes every 6 hours, so visitors rarely hit github's rate limit). the worker is what makes it live and editable.

## changing stuff

- **default words** (bio, now, projects, the first log post) are in `src/lib/content.js`. they get baked into the html at build time. once the worker is up, anything you change in `/admin` overrides them
- **usernames, timezone, avatar** are in `src/config.js`
- **looks** are in `src/style.css`. both themes' colors are at the top
- **japanese text**: the page ships a tiny cut of the Yomogi font with only the characters it uses. after changing japanese text, re-cut it (instructions at the top of `scripts/subset-jp-font.py`)
- text in the bio, now rows, projects and log understands `*italic*`, `` `code` `` and `[label](https://link)`. everything else is escaped

## deploying the site (github pages)

1. repo **settings → pages → source: github actions**
2. same page, **custom domain**: `chiikabu.moe` (`public/CNAME` already says so)
3. at the domain registrar:
   - `A` records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `AAAA` records: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - optional `CNAME` for `www` → `chiikabu.github.io`
4. once the certificate is issued, tick **enforce https**

pushes to `main` deploy. it also redeploys every 6 hours to refresh the github snapshot.

## the worker (live content, admin, telegram)

needs a free cloudflare account and a telegram bot.

1. talk to [@BotFather](https://t.me/BotFather): `/newbot`, keep the token
2. deploy:

   ```sh
   cd worker
   npx wrangler login
   npx wrangler kv namespace create KV         # paste the id into wrangler.toml
   npx wrangler secret put SECRET              # a long random string (webhook + admin sessions)
   npx wrangler secret put BOT_TOKEN           # from botfather
   npx wrangler secret put OWNER_CHAT_ID       # put 0 for now, fixed in step 4
   npx wrangler deploy                         # prints https://chiikabu-api.<you>.workers.dev
   ```

3. open `https://chiikabu-api.<you>.workers.dev/setup?key=<SECRET>` once. that hooks the bot up to the worker
4. message your bot `/start`. it replies with your chat id. run `npx wrangler secret put OWNER_CHAT_ID` again with that number
5. in the github repo: **settings → secrets and variables → actions → variables**, add `API_URL` = the workers.dev url, then re-run the deploy workflow

optional secrets:

- `GITHUB_TOKEN`: a [fine-grained token](https://github.com/settings/personal-access-tokens) with no extra permissions (public data only). without it the worker shares github's 60-an-hour anonymous limit, which is fine at a 10 minute refresh but tight
- `ADMIN_PASSWORD`: lets you log in to `/admin` with a password as well as with a telegram code

### the admin panel

`https://chiikabu.moe/admin/`. press "send me a code", the bot sends you a 6-digit code (or a link that logs you straight in). sessions last 14 days.

in there: status, log posts, the inbox (notes and doodles people sent), and the whole page: bio, links, the now list, the featured project, more projects, which sections show, plus backup/restore. ctrl/cmd+s saves.

### telegram commands

from your own chat with the bot:

| command | does |
| --- | --- |
| `/status fighting the audio host layer` | sets the line under the clock |
| `/status` · `/clear` | shows it · removes it |
| `/post got audio working` | adds to the log |
| `/unpost` | removes the latest post |
| `/now playing: balatro` | sets a row in the now list |
| `/now playing` · `/now` | removes that row · lists the rows |
| `/login` | sends you a one-time admin link |
| `/help` | all of the above |

### limits

notes: one per minute per ip, `MAX_PER_DAY` (100) a day in total, only from `ALLOWED_ORIGINS`, plus a honeypot field. admin codes: one a minute, five guesses each, five minutes to use. passwords: eight tries per ip per 15 minutes. everything fits comfortably in cloudflare's free plan for a personal site.

## credits

fonts: Zen Maru Gothic, IBM Plex Mono and a tiny cut of Yomogi for the japanese (all SIL Open Font License, via fontsource / google fonts; Yomogi's license is in `src/fonts/`). profile picture and favicon come straight from github.
