// Plan 041: HaxJobs' themes. One calm warm dark (Hax), one calm matte dark (Matte, Plan 059), two editorial lights
// (Editorial cream and Paper ivory with terracotta), one cool dark (Slate) and, from Plan 046, High contrast (black on
// white, for easy reading). Pure data and a small document applier so the app, DSH chrome, Hax's conversation and the
// Settings dialog all move together. No React, no network.
//
// Plan 046: this is the one place a colour is chosen. The theme blocks in v3.css, settings.css and chat.css are written
// from here by `node tokens/check-palettes.mjs --write`; change a value here, run that, then build.

const PALETTES = {
  hax: {
    id: 'hax', name: 'Hax', note: 'Warm dark', scheme: 'dark',
    paper: '#171512', paper2: '#1E1B18', paper3: '#27231F', card: '#1E1B18',
    ink: '#F3EEE4', ink2: '#CFC7BA', ink3: '#A79E90',
    rule: '#322D27', rule2: '#463F37', wash: '#25211D',
    blue: '#5BB9ED', action: '#2AA5E6', actionHover: '#49B6EF', onAction: '#0C1A21', blueInk: '#82CCF2', blueWash: '#1A2C36',
    red: '#FF7A6E', redWash: '#2F1A17', green: '#63D29A', greenWash: '#132A20', amber: '#F0B45C', amberWash: '#2C2214',
    rawBg: '#0B0907', rawInk: '#E5DDD0', rawRule: '#2E2924',
    line: '#2E2A25', rail: '#0E0C0A', rail2: '#14110E', railInk: '#F3EEE4', railMuted: '#A89E8F', railRule: '#2E2924',
    selected: '#2C2621', danger: '#c4453d', scrim: 'rgba(8, 6, 4, .62)',
    shadow: '0 1px 2px rgba(0, 0, 0, .45), 0 18px 48px rgba(0, 0, 0, .55)',
    railOn: 'rgba(255,255,255,.10)', railHover: 'rgba(255,255,255,.06)', sidebar: '#171512',
    swatch: { bg: '#171512', surface: '#2A2520', ink: '#F3EEE4', accent: '#5BB9ED' },
  },
  matte: {
    id: 'matte', name: 'Matte', note: 'Calm matte dark', scheme: 'dark',
    paper: '#11120F', paper2: '#161713', paper3: '#1B1C18', card: '#1A1B17',
    ink: '#F0EFE8', ink2: '#B5B6AB', ink3: '#8A8C80',
    rule: '#2A2C25', rule2: '#3A3D34', wash: '#1E201B',
    blue: '#66B9E9', action: '#5DB9EB', actionHover: '#72C5EE', onAction: '#102D3D', blueInk: '#9FD8F5', blueWash: '#1A2932',
    red: '#DF8A81', redWash: '#33221F', green: '#78C5A0', greenWash: '#182A22', amber: '#D2AF70', amberWash: '#2D2618',
    rawBg: '#0B0C0A', rawInk: '#E8E7DF', rawRule: '#2A2C25',
    line: '#2A2C25', rail: '#0D0E0C', rail2: '#131410', railInk: '#F0EFE8', railMuted: '#9A9C90', railRule: '#2A2C25',
    selected: '#24261F', danger: '#C4453D', scrim: 'rgba(8, 10, 7, .62)',
    shadow: '0 1px 2px rgba(0, 0, 0, .45), 0 18px 48px rgba(0, 0, 0, .55)',
    railOn: 'rgba(255, 255, 255, .10)', railHover: 'rgba(255, 255, 255, .06)', sidebar: '#11120F',
    swatch: { bg: '#11120F', surface: '#1A1B17', ink: '#F0EFE8', accent: '#66B9E9' },
  },
  editorial: {
    id: 'editorial', name: 'Editorial', note: 'Cream light', scheme: 'light',
    paper: '#F1ECE2', paper2: '#E9E3D6', paper3: '#DFD7C7', card: '#FBF8F1',
    ink: '#1F1B16', ink2: '#4B4339', ink3: '#766C5E',
    rule: '#DBD2C2', rule2: '#C4B9A5', wash: '#E8E1D3',
    blue: '#1C9CE5', action: '#0B6EA8', actionHover: '#095D8F', onAction: '#FFFFFF', blueInk: '#075B8A', blueWash: '#E2EEF2',
    red: '#B33A2E', redWash: '#F7E6E1', green: '#2F6E48', greenWash: '#E5EFE7', amber: '#94601B', amberWash: '#F5EBDD',
    rawBg: '#F7F3EA', rawInk: '#241E18', rawRule: '#DBD2C2',
    line: '#E2E7E8', rail: '#E9E3D6', rail2: '#DFD7C7', railInk: '#1F1B16', railMuted: '#766C5E', railRule: '#DBD2C2',
    selected: '#DDE5E2', danger: '#A8392E', scrim: 'rgba(31, 27, 22, .42)',
    shadow: '0 1px 2px rgba(31, 27, 22, .07), 0 16px 40px rgba(31, 27, 22, .14)',
    railOn: 'rgba(31,27,22,.09)', railHover: 'rgba(31,27,22,.055)', sidebar: '#ECE6DA',
    swatch: { bg: '#F1ECE2', surface: '#FBF8F1', ink: '#1F1B16', accent: '#0B6EA8' },
  },
  paper: {
    id: 'paper', name: 'Paper', note: 'Ivory and terracotta', scheme: 'light',
    paper: '#F6F0E4', paper2: '#EFE7D8', paper3: '#E6DAC6', card: '#FFFCF6',
    ink: '#241E18', ink2: '#514639', ink3: '#7C6D5B',
    rule: '#E2D5C0', rule2: '#CCB99D', wash: '#EDE4D4',
    blue: '#C2603A', action: '#A94E28', actionHover: '#8F3F1E', onAction: '#FFF9F2', blueInk: '#9C4524', blueWash: '#F8E9DF',
    red: '#B33A2E', redWash: '#F8E5DE', green: '#3E7048', greenWash: '#E8F0E4', amber: '#94601B', amberWash: '#F6EBD9',
    rawBg: '#FBF7EF', rawInk: '#241E18', rawRule: '#E2D5C0', onInk: '#FFF9F2',
    line: '#E2E7E8', rail: '#EFE7D8', rail2: '#E6DAC6', railInk: '#241E18', railMuted: '#7C6D5B', railRule: '#E2D5C0',
    selected: '#F0E2D6', danger: '#A8392E', scrim: 'rgba(36, 30, 24, .42)',
    shadow: '0 1px 2px rgba(36, 30, 24, .07), 0 16px 40px rgba(36, 30, 24, .14)',
    railOn: 'rgba(36,30,24,.09)', railHover: 'rgba(36,30,24,.055)', sidebar: '#F0E8DA',
    swatch: { bg: '#F6F0E4', surface: '#FFFCF6', ink: '#241E18', accent: '#A94E28' },
  },
  slate: {
    id: 'slate', name: 'Slate', note: 'Cool dark', scheme: 'dark',
    paper: '#101318', paper2: '#161A21', paper3: '#1E242E', card: '#161A21',
    ink: '#E8ECF2', ink2: '#C1C8D4', ink3: '#8E97A6',
    rule: '#252C37', rule2: '#374252', wash: '#1C222C',
    blue: '#8CA8FF', action: '#7C8DF0', actionHover: '#95A4FF', onAction: '#0C1020', blueInk: '#B4C2FF', blueWash: '#1F2740',
    red: '#FF8A80', redWash: '#2D1B1C', green: '#7DDC9F', greenWash: '#17281F', amber: '#E7B86A', amberWash: '#2C2418',
    rawBg: '#0A0D12', rawInk: '#DDE3EC', rawRule: '#252C37',
    line: '#2E2A25', rail: '#0C0F14', rail2: '#131820', railInk: '#E8ECF2', railMuted: '#8E97A6', railRule: '#252C37',
    selected: '#222A36', danger: '#c4453d', scrim: 'rgba(8, 6, 4, .62)',
    shadow: '0 1px 2px rgba(0, 0, 0, .5), 0 18px 48px rgba(0, 0, 0, .55)',
    railOn: 'rgba(255,255,255,.10)', railHover: 'rgba(255,255,255,.06)', sidebar: '#0D1015',
    swatch: { bg: '#101318', surface: '#1E242E', ink: '#E8ECF2', accent: '#8CA8FF' },
  },
  contrast: {
    id: 'contrast', name: 'High contrast', note: 'Black on white', scheme: 'light',
    paper: '#FFFFFF', paper2: '#F4F4F4', paper3: '#E8E8E8', card: '#FFFFFF',
    ink: '#000000', ink2: '#1A1A1A', ink3: '#404040',
    rule: '#8A8A8A', rule2: '#5A5A5A', wash: '#EFEFEF',
    blue: '#003D99', action: '#0047B3', actionHover: '#003A94', onAction: '#FFFFFF', blueInk: '#003D99', blueWash: '#E5EEFC',
    red: '#8F0000', redWash: '#FDEAEA', green: '#08501D', greenWash: '#E6F4EA', amber: '#5C3800', amberWash: '#FFF1D6',
    rawBg: '#F4F4F4', rawInk: '#000000', rawRule: '#8A8A8A',
    line: '#8A8A8A', rail: '#F4F4F4', rail2: '#E8E8E8', railInk: '#000000', railMuted: '#404040', railRule: '#8A8A8A',
    selected: '#DCE7FA', danger: '#8F0000', scrim: 'rgba(0, 0, 0, .6)',
    shadow: '0 0 0 1px rgba(0, 0, 0, .35), 0 16px 40px rgba(0, 0, 0, .24)',
    railOn: 'rgba(0,0,0,.12)', railHover: 'rgba(0,0,0,.07)', sidebar: '#F4F4F4',
    swatch: { bg: '#FFFFFF', surface: '#E8E8E8', ink: '#000000', accent: '#0047B3' },
  },
}

/** The same in every theme: the Hax mark, text on a solid coloured fill, and the printed page (a CV stays on white). */
export const FIXED = Object.freeze({
  '--mark-blue': '#1C9CE5', '--mark-ink': '#1B1B1B', '--mark-edge': '#000', '--mark-paper': '#FFFFFF', '--mark-dots': '#3A3A3A', '--mark-glow': 'rgba(190, 215, 235, .55)',
  '--on-fill': '#FFFFFF',
  '--doc-bg': '#FFFFFF', '--doc-ink': '#172027', '--doc-head': '#121A1F', '--doc-body': '#2C3A41', '--doc-letter': '#1F2B31',
  '--doc-chip-ink': '#34434A', '--doc-sub': '#4E5D65', '--doc-meta': '#596870', '--doc-marker': '#6B7178',
  '--doc-rule': '#DDD8CD', '--doc-chip-rule': '#D8D4CA', '--doc-row-rule': '#E4E0D7', '--doc-link': '#1F5FAE',
  '--doc-code-bg': '#F4F2EC', '--doc-red': '#B0212C',
})

export const THEMES = Object.freeze([PALETTES.hax, PALETTES.matte, PALETTES.editorial, PALETTES.paper, PALETTES.slate, PALETTES.contrast].map((t) => Object.freeze({ ...t, swatch: Object.freeze({ ...t.swatch }) })))
export const THEME_IDS = Object.freeze(THEMES.map((t) => t.id))
export const DEFAULT_THEME = 'hax'

/** Map legacy stored `dark`/`light` and unknown values onto a real theme. */
export function normaliseTheme(value) {
  if (value === 'dark') return 'hax'
  if (value === 'light') return 'editorial'
  return THEME_IDS.includes(value) ? value : DEFAULT_THEME
}

export function themeOf(value) {
  return PALETTES[normaliseTheme(value)]
}
export function schemeOf(value) { return themeOf(value).scheme }

/** Theme tokens for the document root, including DSH aliases so DSH's chrome and needs panels move with the theme. */
export function themeVars(value) {
  const t = themeOf(value)
  const dark = t.scheme === 'dark'
  return {
    ...FIXED,
    '--page': t.paper, '--line': t.line, '--selected': t.selected, '--danger': t.danger, '--scrim': t.scrim,
    '--rail': t.rail, '--rail-2': t.rail2, '--rail-ink': t.railInk, '--rail-muted': t.railMuted, '--rail-rule': t.railRule,
    '--paper': t.paper, '--paper-2': t.paper2, '--paper-3': t.paper3, '--card': t.card,
    '--ink': t.ink, '--ink-2': t.ink2, '--ink-3': t.ink3,
    '--rule': t.rule, '--rule-2': t.rule2, '--wash': t.wash,
    '--blue': t.blue, '--action': t.action, '--action-hover': t.actionHover, '--on-action': t.onAction,
    '--blue-ink': t.blueInk, '--blue-wash': t.blueWash,
    '--red': t.red, '--red-wash': t.redWash, '--green': t.green, '--green-wash': t.greenWash,
    '--amber': t.amber, '--amber-wash': t.amberWash, '--shadow': t.shadow,
    '--on-ink': t.onInk ?? (dark ? t.paper : '#FFFFFF'),
    '--raw-bg': t.rawBg, '--raw-ink': t.rawInk, '--raw-rule': t.rawRule,
    '--v3-ink': t.ink, '--v3-muted': t.ink3, '--v3-on': t.railOn, '--v3-hover': t.railHover,
    '--v3-line': t.rule, '--v3-panel': t.paper2, '--v3-accent': t.blue, '--v3-accent-ink': t.blueInk,
    '--dsw-alias-bg-base': t.paper, '--dsw-alias-bg-layer-1': t.paper2, '--dsw-alias-bg-layer-2': t.paper3,
    '--dsw-alias-label-primary': t.ink, '--dsw-alias-label-secondary': t.ink2, '--dsw-alias-label-tertiary': t.ink3,
    '--dsw-alias-border-l1': t.rule, '--dsw-alias-border-l2': t.rule2,
    '--dsw-alias-interactive-bg-hover': t.wash,
    '--dsw-specific-input-major': t.card,
    '--dsw-specific-sidebar-fill': t.sidebar, '--dsw-specific-sidebar-glass-fill': t.sidebar,
    '--dsw-alias-button-elevated-fill': t.paper3, '--dsw-alias-border-l3': t.rule2,
    '--dsw-alias-label-primary-inverted': t.paper, '--dsw-alias-bg-elevated': t.paper2,
    '--dsw-alias-button-info-fill': t.action, '--dsw-alias-state-business-primary': t.action,
    '--dsw-alias-state-success-primary': t.green, '--dsw-alias-state-error-primary': t.red,
    '--dsw-alias-state-warn-primary': t.amber, '--dsw-alias-state-warn-secondary': t.amber,
    '--dsw-alias-state-warn-tertiary': t.amberWash,
    '--dsw-alias-bg-mask-1': dark ? 'rgba(0, 0, 0, .58)' : 'rgba(31, 27, 22, .36)',
    '--dsw-alias-label-on-color': t.onAction,
  }
}

/** Apply a theme to the document: root tokens for DSH, Hax's conversation and portalled dialogs, plus data attributes. */
export function applyThemeToDocument(value) {
  const id = normaliseTheme(value)
  const t = PALETTES[id]
  if (typeof document === 'undefined') return id
  const vars = themeVars(id)
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches !== true
  for (const el of [document.documentElement, document.body]) {
    if (!el) continue
    el.setAttribute('data-hj-theme', id)
    el.style.colorScheme = t.scheme
    el.style.transition = calm ? 'background-color .22s ease, color .22s ease' : ''
    for (const [key, val] of Object.entries(vars)) el.style.setProperty(key, val)
  }
  if (document.body) document.body.style.background = t.paper
  if (document.documentElement) document.documentElement.style.background = t.paper
  return id
}
