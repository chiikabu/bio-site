# chiikabu.moe

my page, done up as a windows vista desktop: glass windows you can drag, resize, minimize and maximize, a taskbar with a start menu, and a sidebar of gadgets. the first visit of a session starts on the welcome screen.

- **welcome center**: who i am, my clock (pacific time, and how far ahead/behind you are), and shortcuts to everything else
- **projects**: an explorer window. the featured project and a few more as files, with a preview pane (write-up, live stars, languages, latest commits) and a details pane. *elsewhere* is a second folder: pull requests i got merged into other people's repos
- **the game**: "play it in your browser" opens it in a browser window on the desktop (an iframe), so nobody has to leave the page. closing the window stops it
- **log.txt**: notepad. short posts that change often
- **task manager**: a year of github contributions as performance graphs, recent public events on the activity tab, and an applications tab that lists the open windows and can switch to them or end them
- **say hi**: a new-message window. visitors can write a note and attach a drawing; it lands in my telegram and the admin inbox
- **paint**: the sixteen tools, an options box per tool, the 28-colour box (right-click sets the background colour, double-click mixes a new one), selections you can move, cut, copy and paste, undo/redo, zoom with a grid, a resizable canvas, save as png, and file > send to attach the picture to a note
- **the rest of the desktop**: working menu bars, a run box (`notepad`, `mspaint`, `taskmgr`…), flip 3d, right-click menus on the desktop, icons, title bars and taskbar buttons, draggable and deletable desktop icons, closable gadgets, tray pop-ups for the clock, volume and network, and lock / sleep / log off / restart / shut down in the start menu
- **more programs** (start menu > all programs, or the run box): calculator, a command prompt (`help` lists what it knows), mines, and a recycle bin that deleted desktop icons go to
- **tip jar**: a monero address with a copy button and a qr code. hidden until an address is set
- **sidebar**: analog clock and calendar on my time, a notes gadget with the *now* list, and my picture
- **status**: pops up as a balloon from the tray
- **window color**: personalize, in the start menu. tints the glass, per browser

now, the log and the status can be edited in the admin panel or straight from telegram, and every open tab picks the changes up within about 30 seconds, no reload.

on a phone, or anything without a mouse, the windows stack in one column instead of floating.

[anime.js](https://animejs.com) v4 handles the window motion (opening, closing, shrinking into the taskbar and back, maximizing) and things sliding in when they update; hover fades and the welcome screen are plain css. [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) draws the tip jar's qr code (loaded only when someone asks for it). everything else is hand-rolled.

## easter eggs

- the konami code (↑ ↑ ↓ ↓ ← → ← → b a) switches to windows classic, and back
- `bsod` in the run box or the command prompt
- poke my picture in the welcome center a few times
- the recycle bin is never quite empty
- the command prompt has opinions: try `sudo`, `ls`, `rm`, `vim`, `matrix`, `kabu`, and `dir /a`
- leave the desktop alone for three minutes and a screen saver starts (`scrnsave` starts it now)
- dividing by zero in the calculator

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

- **default words** (bio, now, projects, the first log post, the monero address) are in `src/lib/content.js`. they get baked into the html at build time. once the worker is up, anything you change in `/admin` overrides them
- **usernames, timezone, avatar** are in `src/config.js`
- **looks** are in `src/styles/`, one file per part of the screen. `base.css` has the wallpaper, the glass window frame and the standard controls, and is shared with the admin panel; `apps/` has one file per program. the icons are in `src/desktop/icons.svg`
- **windows**: each one is a `<section class="window">` in `index.html`. `data-x`/`data-y` say where it starts (0 to 1 across the free space), `data-start="closed"` keeps it shut until it's opened, `data-start="hidden"` keeps it shut on phones too
- **code**: `src/desktop/` is the desktop itself (window manager, taskbar, start menu, tray, sidebar, menus, dialogs, easter eggs), `src/apps/` is one file per program (paint is a folder), `src/content/` loads and renders the live content, `src/lib/` is shared with the worker. `src/main.js` wires them together
- `{{name}}` in `index.html` is filled in at build time by `vite.config.js`: the default content and the icon sprite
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

in there: status, log posts, the inbox (notes and doodles people sent), and the whole page: bio, links, the monero address, the now list, the featured project, more projects, which sections show, plus backup/restore. ctrl/cmd+s saves.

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

no web fonts: it uses segoe ui where the system has it and falls back to tahoma or the system font. the icons and wallpaper are drawn for this page, nothing is taken from windows itself. profile picture and favicon come straight from github.
