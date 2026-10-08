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

  // the worker in worker/ (see README). defaults to current origin so live features,
  // doodle pad, and admin panel work without explicit env var
  api: (import.meta.env?.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, ''),
};
