export const config = {
  github: 'chiikabu',
  featuredRepo: 'the-browsing-of-isaac',
  telegram: 'shisa',
  timezone: 'America/Los_Angeles',

  avatar: 'https://avatars.githubusercontent.com/u/172942559?s=400&v=4',

  api: (import.meta.env?.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, ''),
};
