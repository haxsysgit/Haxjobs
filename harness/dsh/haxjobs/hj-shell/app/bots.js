// Plan 047 (owner, 23 December): each agent's face. A small bot of Hax's family: the same dark face and lit eyes, in its
// own colour, wearing one thing from its line of work. Drawn as text so the chat's CSS can use the same picture.
//
// The eyes say how it is: open, closed while it rests, wide when it needs the person.

/** Body, shade, eyes and trim of each colour. The names come from hj/lib/agent-looks.mjs. */
export const TONE_COLOURS = Object.freeze({
  violet: ['#A585EA', '#7D5CC6', '#E9DFFF', '#C7B0F8'], teal: ['#3FB8A6', '#268878', '#CFF7EF', '#7FDACA'], coral: ['#F0826A', '#C65A43', '#FFE3DB', '#FFB4A2'], gold: ['#E8B048', '#B9832A', '#FFF0CC', '#F8D27C'],
  rose: ['#E57BA6', '#B9527D', '#FFE0EC', '#F6ABC9'], moss: ['#8DB35B', '#658A36', '#E9F6D4', '#BEDA90'], slate: ['#9AA6B2', '#6F7B88', '#E6EDF3', '#C3CDD7'],
})
export const toneOf = (tone) => TONE_COLOURS[tone] ?? TONE_COLOURS.slate

// What each one wears: [behind the head, in front of it]. A is the body colour, B its shade, C the light of its eyes, D what it wears.
const WEARS = {
  code: ['<path d="M16 14 11.500 6.500M32 14l4.500-7.500" stroke="B" stroke-width="2.800" stroke-linecap="round"/><circle cx="11" cy="6" r="3" fill="D"/><circle cx="37" cy="6" r="3" fill="D"/>', ''],
  data: ['<path d="M15 14V9M24 14V4.500M33 14V7" stroke="B" stroke-width="4.200" stroke-linecap="round"/><path d="M24 4.500V9" stroke="D" stroke-width="4.200" stroke-linecap="round"/>', ''],
  office: ['<path d="M7 26V22a17 15 0 0 1 34 0v4" fill="none" stroke="B" stroke-width="3.200"/>', '<rect x="3.500" y="22" width="6.500" height="11" rx="3.200" fill="D"/><rect x="38" y="22" width="6.500" height="11" rx="3.200" fill="D"/><path d="M41 33c0 5-5 6.500-9.500 6.500" fill="none" stroke="D" stroke-width="2.400" stroke-linecap="round"/>'],
  public: ['', '<path d="M24 3 45 10.500 24 18 3 10.500z" fill="B"/><path d="M24 3 45 10.500 24 18z" fill="D" opacity=".350"/><path d="M41 12v8" stroke="D" stroke-width="2.200" stroke-linecap="round"/><circle cx="41" cy="21.500" r="2.200" fill="D"/>'],
  hands: ['', '<path d="M8.500 17.500a15.500 13.500 0 0 1 31 0z" fill="D"/><path d="M20.500 4.700h7v12.800h-7z" fill="B"/><rect x="4.500" y="15.500" width="39" height="4.400" rx="2.200" fill="B"/>'],
  clean: ['', '<path d="M38 2.500l1.900 5.100 5.100 1.900-5.100 1.900L38 16.500l-1.900-5.100L31 9.500l5.100-1.900z" fill="D"/><circle cx="29.500" cy="6" r="1.700" fill="D"/>'],
  care: ['<path d="M24 14v-3" stroke="B" stroke-width="3" stroke-linecap="round"/>', '<path d="M24 12.500c-4-2.600-6-4.500-6-6.900a3 3 0 0 1 6-1.200 3 3 0 0 1 6 1.200c0 2.400-2 4.300-6 6.900z" fill="D"/>'],
  teach: ['', '<circle cx="18" cy="27" r="6.300" fill="none" stroke="D" stroke-width="1.900"/><circle cx="30" cy="27" r="6.300" fill="none" stroke="D" stroke-width="1.900"/>'],
  money: ['<path d="M24 14v-3" stroke="B" stroke-width="3" stroke-linecap="round"/>', '<circle cx="24" cy="7" r="5.300" fill="D"/><path d="M24 4.500v5" stroke="B" stroke-width="2" stroke-linecap="round"/>'],
  sell: ['', '<path d="M33 9.500 44 4v14l-11-4.500z" fill="D"/><rect x="28.500" y="8.500" width="5" height="6" rx="1.500" fill="B"/>'],
  design: ['', '<path d="M8 15.500C8 8.500 16 5 25 5.500S41 11 40 15.500c-6 2.500-26 2.500-32 0z" fill="B"/><path d="M27 5.500l2-3.500" stroke="B" stroke-width="2.600" stroke-linecap="round"/>'],
  food: ['', '<path d="M13 17v-3.500a5.500 5.500 0 0 1 2-10.500 9 6 0 0 1 18 0 5.500 5.500 0 0 1 2 10.500V17z" fill="D"/><path d="M13 15h22" stroke="B" stroke-width="2"/>'],
  shop: ['<path d="M17 14V10a7 7 0 0 1 14 0v4" fill="none" stroke="D" stroke-width="2.800"/>', ''],
  move: ['', '<path d="M10 15.500C10 9 16 6 23 6s13 3 13 9.500z" fill="B"/><path d="M28 13.500h15a2 2 0 0 1 0 4H28z" fill="D"/>'],
  guard: ['', '<path d="M24 3l8 2.500v5c0 4-3.500 6-8 7.500-4.500-1.500-8-3.500-8-7.500v-5z" fill="D"/>'],
  people: ['', '<path d="M27 3h13a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4h-6l-4.500 3.500V14A4 4 0 0 1 23 10V7a4 4 0 0 1 4-4z" fill="D"/>'],
  science: ['<path d="M24 14V9" stroke="B" stroke-width="3" stroke-linecap="round"/>', '<circle cx="24" cy="7" r="2.600" fill="D"/><ellipse cx="24" cy="7" rx="9" ry="3.600" fill="none" stroke="D" stroke-width="1.700" transform="rotate(-18 24 7)"/>'],
  write: ['', '<path d="M31 17C32 9 37 4 45 2.500 45 10 40 15.500 31 17z" fill="D"/><path d="M29.500 19 40 7.500" stroke="B" stroke-width="1.700" stroke-linecap="round"/>'],
  night: ['', '<path d="M39.500 14.500A7.500 7.500 0 1 1 34 2.500a6 6 0 0 0 5.500 12z" fill="D"/>'],
  scout: ['<path d="M24 14V9.500" stroke="B" stroke-width="3" stroke-linecap="round"/>', '<circle cx="24" cy="6" r="3.300" fill="none" stroke="D" stroke-width="2.400"/>'],
}
const EYES = {
  open: '<circle cx="18" cy="27" r="2.700"/><circle cx="30" cy="27" r="2.700"/>',
  rest: '<path d="M15.200 27.500h5.600M27.200 27.500h5.600" fill="none" stroke="C" stroke-width="2.300" stroke-linecap="round" opacity=".700"/>',
  asks: '<circle cx="18" cy="26.500" r="3.700"/><circle cx="30" cy="26.500" r="3.700"/>',
}

/** An agent's colours for a piece of the page to use: its own, a deeper one, and what is written on top. Hax keeps the app's own. */
export const toneVars = (agent) => (!agent || agent.id === 'hax' ? {} : { '--who': toneOf(agent.tone)[0], '--who-deep': toneOf(agent.tone)[1], '--on-who': '#14171B' })

/** The bot as SVG text. `mood`: open, rest or asks. */
export function botSvg({ look = 'scout', tone = 'slate', mood = 'open', size = 48 } = {}) {
  const [a, b, c, d] = toneOf(tone), [behind, front] = WEARS[look] ?? WEARS.scout
  const paint = (s) => s.replace(/="A"/g, `="${a}"`).replace(/="B"/g, `="${b}"`).replace(/="C"/g, `="${c}"`).replace(/="D"/g, `="${d}"`)
  return paint(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">${behind}`
    + '<rect x="4" y="24" width="5" height="9" rx="2.500" fill="B"/><rect x="39" y="24" width="5" height="9" rx="2.500" fill="B"/>'
    + '<rect x="7" y="13" width="34" height="29" rx="10" fill="A"/><path d="M7 32v0a10 10 0 0 0 10 10h14a10 10 0 0 0 10-10v3a10 10 0 0 1-10 10H17A10 10 0 0 1 7 35z" fill="B"/>'
    + `<rect x="11.500" y="19.500" width="25" height="15" rx="7.500" fill="#14171B"/><g class="bot-eyes" fill="C">${EYES[mood] ?? EYES.open}</g>${front}</svg>`)
}
export const botUrl = (options) => `url("data:image/svg+xml,${encodeURIComponent(botSvg(options))}")`
