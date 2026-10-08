// the stuff you'll actually want to change lives here (and the words live in index.html)

export const config = {
  github: 'chiikabu',
  featuredRepo: 'the-browsing-of-isaac',
  featuredUrl: 'https://chiikabu.github.io/the-browsing-of-isaac/',
  x: 'chiikabu',
  telegram: 'shisa',
  timezone: 'America/Los_Angeles',

  // swap for '/me.jpg' (drop the file in public/) if you want a different picture than github's.
  // the favicon links at the top of index.html point at the same github picture
  avatar: 'https://avatars.githubusercontent.com/u/172942559?s=400&v=4',

  // the telegram relay worker (see worker/ + README). empty = notes open t.me instead
  relay: (import.meta.env?.VITE_RELAY_URL || '').replace(/\/$/, ''),
};
