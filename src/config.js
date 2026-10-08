// the stuff you'll actually want to change lives here. the words live in src/lib/content.js
// (or, once the api is up, in the admin panel at /admin)

export const config = {
  github: 'chiikabu',
  featuredRepo: 'the-browsing-of-isaac',
  telegram: 'shisa',
  timezone: 'America/Los_Angeles',

  // swap for '/me.jpg' (drop the file in public/) if you want a different picture than github's.
  // the favicon links at the top of index.html point at the same github picture
  avatar: 'https://avatars.githubusercontent.com/u/172942559?s=400&v=4',

  // the worker in worker/ (setup in worker/wrangler.toml). empty = everything still works, just without live content,
  // the admin panel, or notes going through the bot
  api: (import.meta.env?.VITE_API_URL || '').replace(/\/$/, ''),
};
