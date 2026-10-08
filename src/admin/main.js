import '@fontsource/zen-maru-gothic/latin-500.css';
import '@fontsource/zen-maru-gothic/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '../style.css';
import './admin.css';

import { animate, stagger } from 'animejs';
import { config } from '../config.js';
import { initTheme } from '../parts/theme.js';
import { DEFAULT_CONTENT, DEFAULT_LOG, SECTION_NAMES, LIMITS, mergeContent } from '../lib/content.js';
import { block } from '../lib/markup.js';
import { ago } from '../lib/time.js';
import { logDate } from '../lib/render.js';

const motion = document.documentElement.classList.contains('motion');
initTheme({ motion });

const api = config.api;
const $app = document.getElementById('app');
const $logout = document.getElementById('logout');
const $toast = document.getElementById('toast');

// ---------- tiny helpers ----------

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let toastTimer;
function toast(text) {
  $toast.textContent = text;
  $toast.hidden = false;
  clearTimeout(toastTimer);
  if (motion) animate($toast, { opacity: [0, 1], y: [8, 0], duration: 250, ease: 'outQuad' });
  toastTimer = setTimeout(() => ($toast.hidden = true), 2600);
}

function panel(title, hint, ...body) {
  return h('section', { class: 'block panel' }, h('h2', {}, title), hint && h('p', { class: 'panel__hint' }, hint), ...body);
}

function button(label, onclick, { quiet = false, danger = false } = {}) {
  return h('button', { type: 'button', class: quiet ? `text-btn${danger ? ' danger' : ''}` : 'btn', onclick }, label);
}

// disables a button while its action runs, and reports errors instead of throwing them away
function busy(fn) {
  return async (e) => {
    const btn = e?.currentTarget;
    if (btn) btn.disabled = true;
    try {
      await fn(e);
    } catch (err) {
      if (err.message !== 'logged out') toast(err.message || 'something went wrong');
    } finally {
      if (btn) btn.disabled = false;
    }
  };
}

// ---------- session + api ----------

const KEY = 'chiikabu:admin';
const session = {
  get() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      return s && s.exp > Date.now() ? s.token : null;
    } catch {
      return null;
    }
  },
  set(s) {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* it'll just ask again next time */
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* fine */
    }
  },
};

async function call(path, { method = 'GET', body, raw = false } = {}) {
  const token = session.get();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${api}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (res.status === 401 && token) {
    session.clear();
    showLogin('that session ran out, log in again.');
    throw new Error('logged out');
  }
  if (raw) {
    if (!res.ok) throw new Error(`error ${res.status}`);
    return res;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `error ${res.status}`);
  return data;
}

$logout.addEventListener('click', () => {
  if (dirty() && !confirm('you have unsaved changes. log out anyway?')) return;
  session.clear();
  showLogin('logged out.');
});

// ---------- views ----------

function show(...nodes) {
  $app.replaceChildren(...nodes);
  if (motion) animate([...$app.children], { opacity: [0, 1], y: [8, 0], duration: 450, delay: stagger(60), ease: 'outCubic' });
}

function showSetup() {
  show(
    panel(
      'not set up yet',
      null,
      h('p', {}, "the admin panel talks to the worker in worker/, and this build doesn't know where it is."),
      h('p', { class: 'fine' }, 'deploy the worker, set the API_URL variable in the github repo, and redeploy. the steps are at the top of worker/wrangler.toml.'),
    ),
  );
}

async function showLogin(note) {
  $logout.hidden = true;
  draftRef = null;
  const methods = await call('/admin/methods').catch(() => null);
  if (!methods) {
    show(panel('hm', null, h('p', {}, `can't reach the api at ${api}. is the worker deployed?`)));
    return;
  }

  const done = (s) => {
    session.set(s);
    showDashboard();
  };
  const parts = [];
  if (note) parts.push(h('p', { class: 'fine' }, note));

  if (methods.telegram) {
    const code = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '6-digit code', 'aria-label': 'login code' });
    const form = h(
      'form',
      {
        class: 'inline',
        hidden: true,
        onsubmit: busy(async (e) => {
          e.preventDefault();
          done(await call('/admin/login', { method: 'POST', body: { code: code.value } }));
        }),
      },
      code,
      h('button', { class: 'btn', type: 'submit' }, 'log in'),
    );
    const ask = button(
      'send me a code on telegram',
      busy(async () => {
        await call('/admin/code', { method: 'POST' });
        form.hidden = false;
        ask.textContent = 'send another code';
        ask.className = 'text-btn';
        code.focus();
        toast('sent. check telegram');
      }),
    );
    parts.push(h('div', { class: 'stack' }, ask, form));
  }

  if (methods.password) {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'password', 'aria-label': 'password' });
    parts.push(
      h(
        'form',
        {
          class: 'inline',
          onsubmit: busy(async (e) => {
            e.preventDefault();
            done(await call('/admin/login', { method: 'POST', body: { password: pw.value } }));
          }),
        },
        pw,
        h('button', { class: 'btn', type: 'submit' }, 'log in'),
      ),
    );
  }

  if (!methods.telegram && !methods.password) {
    parts.push(h('p', {}, 'no way to log in is set up yet: set up the telegram bot, or set ADMIN_PASSWORD on the worker.'));
  }

  show(panel('log in', methods.telegram ? 'the bot sends a one-time code to your telegram.' : null, ...parts));
}

async function showDashboard() {
  show(h('p', { class: 'fine' }, 'loading…'));
  let state;
  try {
    state = await call('/admin/state');
  } catch (err) {
    if (err.message !== 'logged out') show(panel('hm', null, h('p', {}, err.message)));
    return;
  }
  $logout.hidden = false;
  show(statusPanel(state), logPanel(state), inboxPanel(state), contentPanel(state));
}

// ---------- status ----------

function statusPanel(state) {
  let status = state.status;
  const now = h('p', { class: 'current' });
  const paint = () => {
    now.replaceChildren(
      ...(status
        ? [h('span', { class: 'status__dot', 'aria-hidden': 'true' }), h('span', {}, status.text), h('span', { class: 'when' }, ago(status.at))]
        : [h('span', { class: 'when' }, 'no status right now')]),
    );
  };
  paint();
  const input = h('input', { maxlength: LIMITS.status, placeholder: 'fighting the audio host layer again', value: status?.text || '', 'aria-label': 'status' });
  const set = busy(async (e) => {
    e.preventDefault();
    ({ status } = await call('/admin/status', { method: 'POST', body: { text: input.value } }));
    paint();
    toast(status ? 'status set' : 'status cleared');
  });
  return panel(
    'status',
    'the line under the clock. you can also send /status to the bot.',
    now,
    h('form', { class: 'inline', onsubmit: set }, input, h('button', { class: 'btn', type: 'submit' }, 'set'),
      button('clear', busy(async () => {
        ({ status } = await call('/admin/status', { method: 'DELETE' }));
        input.value = '';
        paint();
        toast('status cleared');
      }), { quiet: true })),
  );
}

// ---------- log ----------

function logPanel(state) {
  let posts = state.log ?? DEFAULT_LOG;
  const list = h('ol', { class: 'posts' });
  const paint = () =>
    list.replaceChildren(
      ...(posts.length
        ? posts.map((p) =>
            h('li', {},
              h('time', { datetime: p.at, title: ago(p.at) }, logDate(p.at, config.timezone)),
              h('div', { html: block(p.text) }),
              button('delete', busy(async () => {
                if (!confirm('delete this post?')) return;
                await call(`/admin/log/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
                posts = posts.filter((x) => x.id !== p.id);
                paint();
                toast('deleted');
              }), { quiet: true, danger: true }),
            ),
          )
        : [h('li', { class: 'empty' }, 'no posts. the log section hides itself when it is empty.')]),
    );
  paint();

  const text = h('textarea', { rows: 3, maxlength: LIMITS.log, placeholder: 'what happened? *italic* and [links](https://…) work', 'aria-label': 'new post' });
  const count = h('span', { class: 'count mono' }, `0/${LIMITS.log}`);
  text.addEventListener('input', () => (count.textContent = `${text.value.length}/${LIMITS.log}`));
  const post = busy(async (e) => {
    e.preventDefault();
    if (!text.value.trim()) return toast('write something first');
    const res = await call('/admin/log', { method: 'POST', body: { text: text.value } });
    posts = [res.post, ...posts];
    text.value = '';
    count.textContent = `0/${LIMITS.log}`;
    paint();
    if (motion) animate(list.firstElementChild, { opacity: [0, 1], y: [-6, 0], duration: 400 });
    toast('posted');
  });
  return panel(
    'log',
    'short posts, newest first. open tabs pick them up within half a minute. /post in telegram works too.',
    h('form', { class: 'compose', onsubmit: post }, text, h('div', { class: 'inline end' }, count, h('button', { class: 'btn', type: 'submit' }, 'post'))),
    list,
  );
}

// ---------- inbox ----------

function inboxPanel(state) {
  let inbox = state.inbox || [];
  const title = h('span', {}, 'inbox');
  const list = h('ol', { class: 'inbox' });
  const paint = () => {
    title.textContent = inbox.length ? `inbox (${inbox.length})` : 'inbox';
    list.replaceChildren(
      ...(inbox.length
        ? inbox.map((n) => {
            const from = n.from || 'someone';
            const handle = /^@[\w]{4,32}$/.test(n.from || '') ? n.from.slice(1) : null;
            const img = n.doodle ? h('img', { alt: `doodle from ${from}`, loading: 'lazy' }) : null;
            if (img) {
              call(`/admin/doodle/${encodeURIComponent(n.id)}`, { raw: true })
                .then((r) => r.blob())
                .then((b) => (img.src = URL.createObjectURL(b)))
                .catch(() => img.replaceWith(h('p', { class: 'fine' }, 'doodle expired')));
            }
            return h('li', {},
              h('p', { class: 'inbox__head' }, h('b', {}, from), h('span', { class: 'when' }, ` · ${ago(n.at)}`)),
              n.message && h('p', { class: 'inbox__msg' }, n.message),
              img,
              h('p', { class: 'inline' },
                handle && h('a', { href: `https://t.me/${handle}` }, 'reply on telegram'),
                button('delete', busy(async () => {
                  await call(`/admin/inbox/${encodeURIComponent(n.id)}`, { method: 'DELETE' });
                  inbox = inbox.filter((x) => x.id !== n.id);
                  paint();
                  toast('deleted');
                }), { quiet: true, danger: true }),
              ),
            );
          })
        : [h('li', { class: 'empty' }, 'no notes yet.')]),
    );
  };
  paint();
  const section = panel(
    title,
    state.bot ? 'notes and doodles people left on the page. they go to your telegram too.' : "notes and doodles people left on the page. the bot isn't set up, so this is the only place they land.",
    list,
  );
  return section;
}

// ---------- page content ----------

let draftRef = null;
const dirty = () => !!draftRef && !same(draftRef.draft, draftRef.base);
window.addEventListener('beforeunload', (e) => {
  if (dirty()) e.preventDefault();
});

// only what differs from the defaults gets saved, so untouched parts keep following the defaults
const toSave = (d) => Object.fromEntries(Object.keys(DEFAULT_CONTENT).filter((k) => !same(d[k], DEFAULT_CONTENT[k])).map((k) => [k, d[k]]));

function contentPanel(state) {
  const ref = { saved: state.content, base: mergeContent(state.content) };
  ref.draft = clone(ref.base);
  draftRef = ref;

  const bar = h('div', { class: 'savebar', hidden: true },
    h('span', {}, 'unsaved changes'),
    button('discard', () => {
      ref.draft = clone(ref.base);
      rebuild();
    }, { quiet: true }),
    button('save', busy(save)),
  );
  const check = () => {
    const was = bar.hidden;
    bar.hidden = same(ref.draft, ref.base);
    if (was && !bar.hidden && motion) animate(bar, { opacity: [0, 1], y: [12, 0], duration: 300, ease: 'outCubic' });
  };

  async function save() {
    const res = await call('/admin/content', { method: 'PUT', body: { content: toSave(ref.draft) } });
    ref.saved = res.content;
    ref.base = mergeContent(res.content);
    ref.draft = clone(ref.base);
    rebuild();
    toast('saved. the site updates within half a minute');
  }

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's' && draftRef === ref && dirty()) {
      e.preventDefault();
      save().catch((err) => toast(err.message));
    }
  });

  const field = (label, input, note) => h('label', { class: 'field' }, h('span', {}, label), input, note && h('small', {}, note));
  const text = (get, set, props = {}) => {
    const { area, ...rest } = props;
    const el = h(area ? 'textarea' : 'input', { ...rest, value: get() ?? '' });
    el.addEventListener('input', () => {
      set(el.value);
      check();
    });
    return el;
  };

  // list editor: rows of fields with up / down / remove, and an add button
  function rows(get, fields, addLabel, blank) {
    const wrap = h('div', { class: `rows${fields.length > 2 ? ' rows--wrap' : ''}`, style: `--cols:${Math.min(fields.length, 2)}` });
    const paint = () => {
      const list = get();
      const move = (i, d) => () => {
        const [x] = list.splice(i, 1);
        list.splice(i + d, 0, x);
        paint();
        check();
      };
      wrap.replaceChildren(
        ...list.map((item, i) =>
          h('div', { class: 'row' },
            ...fields.map((f) => text(() => item[f.key], (v) => (item[f.key] = v), { placeholder: f.label, 'aria-label': f.label, maxlength: f.max, area: f.area, rows: f.area ? 2 : null })),
            h('div', { class: 'row__tools' },
              h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'move up', disabled: i === 0, onclick: move(i, -1) }, '↑'),
              h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'move down', disabled: i === list.length - 1, onclick: move(i, 1) }, '↓'),
              h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'remove', onclick: () => { list.splice(i, 1); paint(); check(); } }, '×'),
            ),
          ),
        ),
        h('button', { type: 'button', class: 'text-btn add', onclick: () => { list.push(clone(blank)); paint(); check(); wrap.querySelector('.row:last-of-type input, .row:last-of-type textarea')?.focus(); } }, `+ ${addLabel}`),
      );
    };
    paint();
    return wrap;
  }

  const body = h('div', {});
  function rebuild() {
    const d = ref.draft;
    const preview = h('div', { class: 'preview', html: block(d.bio) });
    const bio = text(() => d.bio, (v) => {
      d.bio = v;
      preview.innerHTML = block(v);
    }, { area: true, rows: 5, maxlength: LIMITS.bio, 'aria-label': 'bio' });

    const featuredOn = h('input', { type: 'checkbox', checked: !!d.featured });
    const featuredFields = h('div', { class: 'sub-fields', hidden: !d.featured });
    const paintFeatured = () => {
      const f = d.featured;
      if (!f) return featuredFields.replaceChildren();
      featuredFields.replaceChildren(
        h('div', { class: 'two' },
          field('title', text(() => f.title, (v) => (f.title = v), { maxlength: 80 })),
          field('github repo', text(() => f.repo, (v) => (f.repo = v), { maxlength: 100, placeholder: 'the-browsing-of-isaac' }), 'for live stars, languages and commits'),
        ),
        field('description', text(() => f.description, (v) => (f.description = v), { area: true, rows: 5, maxlength: 900 })),
        field('pipeline', text(() => (f.chain || []).join(', '), (v) => (f.chain = v.split(',').map((s) => s.trim()).filter(Boolean)), { placeholder: 'isaac.exe, ghidra p-code, c, emscripten, wasm' }), 'comma separated, shown with arrows between'),
        h('div', { class: 'two' },
          field('button link', text(() => f.play, (v) => (f.play = v), { placeholder: 'https://…' })),
          field('button label', text(() => f.playLabel, (v) => (f.playLabel = v), { maxlength: 40 })),
        ),
        field('fine print', text(() => f.fine, (v) => (f.fine = v), { area: true, rows: 2, maxlength: 300 })),
      );
    };
    featuredOn.addEventListener('change', () => {
      d.featured = featuredOn.checked ? clone(ref.base.featured || DEFAULT_CONTENT.featured) : null;
      featuredFields.hidden = !featuredOn.checked;
      paintFeatured();
      check();
    });
    paintFeatured();

    const toggles = h('div', { class: 'toggles' },
      ...Object.entries(SECTION_NAMES).map(([key, label]) => {
        const box = h('input', { type: 'checkbox', checked: d.sections[key] !== false });
        box.addEventListener('change', () => {
          d.sections[key] = box.checked;
          check();
        });
        return h('label', { class: 'toggle' }, box, label);
      }),
    );

    const restore = h('input', { type: 'file', accept: 'application/json', hidden: true });
    restore.addEventListener('change', busy(async () => {
      const file = restore.files[0];
      if (!file) return;
      const json = JSON.parse(await file.text());
      ref.draft = mergeContent(json.content ?? json);
      rebuild();
      check();
      toast('loaded the backup. look it over, then save');
    }));

    body.replaceChildren(
      h('h3', { class: 'sub' }, 'bio'),
      field('', bio, h('span', {}, h('code', {}, '*italic*'), ' ', h('code', {}, '`code`'), ' ', h('code', {}, '[label](https://…)'), ', a blank line starts a new paragraph')),
      preview,
      h('h3', { class: 'sub' }, 'links'),
      rows(() => d.links, [{ key: 'label', label: 'label', max: 24 }, { key: 'url', label: 'https://…' }], 'add a link', { label: '', url: '' }),
      h('h3', { class: 'sub' }, 'now'),
      h('p', { class: 'panel__hint' }, 'a few short rows. /now playing: something sets one from telegram.'),
      rows(() => d.now, [{ key: 'label', label: 'label', max: 20 }, { key: 'text', label: 'text (links work)', max: 200 }], 'add a row', { label: '', text: '' }),
      h('h3', { class: 'sub' }, 'featured project'),
      h('label', { class: 'toggle' }, featuredOn, 'show a featured project'),
      featuredFields,
      h('h3', { class: 'sub' }, 'more projects'),
      rows(() => d.projects, [{ key: 'name', label: 'name', max: 60 }, { key: 'repo', label: 'github repo (optional)', max: 100 }, { key: 'url', label: 'https://…' }, { key: 'description', label: 'description', max: 300, area: true }], 'add a project', { name: '', repo: '', url: '', description: '' }),
      h('h3', { class: 'sub' }, 'sections'),
      toggles,
      h('h3', { class: 'sub' }, 'backup'),
      h('p', { class: 'inline' },
        button('download', () => {
          const blob = new Blob([JSON.stringify({ content: ref.saved, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: `chiikabu-content-${new Date().toISOString().slice(0, 10)}.json` });
          a.click();
        }, { quiet: true }),
        button('restore from a file', () => restore.click(), { quiet: true }),
        button('reset everything to the defaults', () => {
          if (!confirm('reset all page content to the built-in defaults? (status, log and inbox stay)')) return;
          ref.draft = clone(DEFAULT_CONTENT);
          rebuild();
          check();
        }, { quiet: true, danger: true }),
        restore,
      ),
    );
    check();
  }
  rebuild();

  return panel('page', 'everything else on the page. saving updates open tabs within half a minute.', body, bar);
}

// ---------- start ----------

if (!api) showSetup();
else {
  const code = new URLSearchParams(location.hash.slice(1)).get('code');
  if (code) {
    history.replaceState(null, '', location.pathname);
    call('/admin/login', { method: 'POST', body: { code } })
      .then((s) => {
        session.set(s);
        showDashboard();
      })
      .catch((err) => showLogin(`${err.message}. ask for a new one?`));
  } else if (session.get()) showDashboard();
  else showLogin();
}
