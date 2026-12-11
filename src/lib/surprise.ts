// ── A little secret ──────────────────────────────────────────────────────────
// Typing SECRET_CODE into the Stats search shows a message instead of a lookup.
// Change the words below whenever you like.

export const SECRET_CODE = 'medali-loves@aminaG'

export const SURPRISE_MESSAGE = {
  to: 'Amina',
  lines: [
    'Out of every skin, every map and every match,',
    'you are still my favourite victory.',
    'I love you.',
  ],
  from: 'Medali',
}

// Matches the code no matter the capitals or extra spaces.
export const isSecretCode = (text: string) =>
  text.trim().toLowerCase().replace(/\s+/g, '') === SECRET_CODE.toLowerCase()
