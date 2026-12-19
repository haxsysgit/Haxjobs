// Copied from haxjobs/packages/profile/src/core/text.ts on 2026-11-03 (Plan 003) so lint runs
// without the paused haxjobs repo. This copy is now the one the campaign uses.
/**
 * Text primitives shared by the parser, the checks and the diff.
 *
 * British English, banned words and emoji rules come from DECISIONS.md §3.
 * Nothing here decides content; it only measures it.
 */

/** DECISIONS.md §3 banned words and phrases (case-insensitive, word-boundary). */
export const BANNED_WORDS: readonly string[] = [
  'passionate',
  'synergy',
  'ninja',
  'rockstar',
  'guru',
  'cutting-edge',
  'leveraging',
  'seamless',
  'robust',
  'responsible for',
  'helped with',
  'worked closely with',
]

/**
 * Curated Americanism map (DECISIONS.md §3, British English). Deliberately a
 * fixed list, not a spell checker: it must be predictable and testable.
 */
export const AMERICANISMS: Readonly<Record<string, string>> = {
  organization: 'organisation',
  organizations: 'organisations',
  organize: 'organise',
  organized: 'organised',
  organizing: 'organising',
  prioritization: 'prioritisation',
  prioritize: 'prioritise',
  prioritized: 'prioritised',
  optimizing: 'optimising',
  optimize: 'optimise',
  optimized: 'optimised',
  optimization: 'optimisation',
  analyzing: 'analysing',
  analyze: 'analyse',
  analyzed: 'analysed',
  center: 'centre',
  centers: 'centres',
  color: 'colour',
  colors: 'colours',
  behavior: 'behaviour',
  behaviors: 'behaviours',
  program: 'programme',
  programs: 'programmes',
  traveled: 'travelled',
  modeling: 'modelling',
  utilize: 'utilise',
  utilized: 'utilised',
  customized: 'customised',
  customizing: 'customising',
  recognize: 'recognise',
  recognized: 'recognised',
  summarize: 'summarise',
  summarized: 'summarised',
  catalog: 'catalogue',
  defense: 'defence',
  aging: 'ageing',
  fulfill: 'fulfil',
  enrollment: 'enrolment',
}

/** Words too common to count as evidence of overlap with a claim. */
const STOP_WORDS = new Set(
  `a an the and or but if then than that this these those in on at to for of with by from as
   is are was were be been being am i my me we our us you your it its it’s they their them he she his her
   not no nor do does did done have has had having will would shall should can could may might must
   about into over under again further once here there when where why how all any both each few more most
   other some such only own same so too very just now also well new work working works worked built build
   building using use used plus across through during before after above below between out up down off
   own per via etc e.g i.e`
    .split(/\s+/)
    .filter(Boolean),
)

/** Normalise the punctuation pdftotext emits; keep real content intact. */
export function normalizeText(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/[\f\v]/g, '')
}

/** One line's indentation (0-based column of the first non-space character). */
export function indentOf(line: string): number {
  const match = line.match(/[^ ]/)
  return match === null ? line.length : (match.index ?? 0)
}

/**
 * Join wrapped lines into one paragraph.
 * A line broken inside a hyphenated token joins without a space; every other
 * break joins with one, which also repairs `about.Right now` → `about. Right now`.
 */
export function joinWrapped(lines: readonly string[]): string {
  const parts: string[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (line.length === 0) continue
    if (parts.length === 0) {
      parts.push(line)
      continue
    }
    const previous = parts[parts.length - 1] as string
    const joinWithoutSpace = /-$/.test(previous) && /^[a-z]/.test(line)
    parts[parts.length - 1] = joinWithoutSpace ? previous + line : `${previous} ${line}`
  }
  return collapseSpaces(parts.join(' '))
}

export function collapseSpaces(input: string): string {
  return input.replace(/[ \t]{2,}/g, ' ').trim()
}

/** Lowercase word tokens, punctuation stripped. */
export function wordTokens(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]+/g, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^[-']+|[-']+$/g, ''))
    .filter((token) => token.length > 0)
}

/** Content words only: no stop words, no tokens shorter than 4 characters. */
export function contentWords(input: string): string[] {
  return wordTokens(input).filter((token) => token.length >= 4 && !STOP_WORDS.has(token))
}

/** Crude, deterministic stem: enough for agent/agents, embed/embedded, OCR/OCR. */
export function stem(word: string): string {
  return word.replace(/(ing|ed|es|s)$/, '').slice(0, 5)
}

/** Function words that carry no evidence, for support scoring. */
const SUPPORT_STOP = new Set([
  'and',
  'the',
  'for',
  'with',
  'into',
  'from',
  'that',
  'this',
  'these',
  'those',
  'are',
  'was',
  'were',
  'not',
  'but',
  'your',
  'our',
  'their',
  'its',
  'has',
  'have',
  'had',
])

/** Tokens used for evidence overlap: 3+ characters, no function words. */
export function evidenceWords(input: string): string[] {
  return wordTokens(input).filter((word) => word.length >= 3 && !SUPPORT_STOP.has(word))
}

export function wordSet(input: string): Set<string> {
  return new Set(contentWords(input))
}

/** How many content words two texts share. */
export function overlapCount(a: string, b: string): number {
  const left = wordSet(a)
  const right = wordSet(b)
  let count = 0
  for (const token of left) if (right.has(token)) count += 1
  return count
}

export function findBannedWords(input: string): string[] {
  const lower = ` ${input.toLowerCase().replace(/[^a-z0-9\s-]+/g, ' ').replace(/\s+/g, ' ')} `
  const hits: string[] = []
  for (const phrase of BANNED_WORDS) {
    if (lower.includes(` ${phrase} `)) hits.push(phrase)
  }
  return hits
}

export function findAmericanisms(input: string): Array<{ found: string; british: string }> {
  const tokens = wordTokens(input)
  const seen = new Set<string>()
  const hits: Array<{ found: string; british: string }> = []
  for (const token of tokens) {
    const british = AMERICANISMS[token]
    if (british !== undefined && !seen.has(token)) {
      seen.add(token)
      hits.push({ found: token, british })
    }
  }
  // Suffix rule for words the map does not list: -ize/-izing/-ization/-yze.
  for (const token of tokens) {
    if (seen.has(token)) continue
    if (/(ize|izes|ized|izing|ization|yze|yzed|yzing)$/.test(token) && token.length > 5) {
      seen.add(token)
      hits.push({
        found: token,
        british: token
          .replace(/ization$/, 'isation')
          .replace(/izing$/, 'ising')
          .replace(/ized$/, 'ised')
          .replace(/izes$/, 'ises')
          .replace(/ize$/, 'ise')
          .replace(/yzed$/, 'ysed')
          .replace(/yzing$/, 'ysing')
          .replace(/yze$/, 'yse'),
      })
    }
  }
  return hits
}

export function hasEmoji(input: string): string[] {
  const matches = input.match(/\p{Extended_Pictographic}/gu)
  return matches === null ? [] : [...new Set(matches)]
}

export function countEmDash(input: string): number {
  return (input.match(/\u2014/g) ?? []).length
}

/** Every run of digits, as written (keeps decimals). */
export function numbersIn(input: string): string[] {
  return input.match(/\d+(?:[.,]\d+)?/g) ?? []
}

/** Length in characters (code points, so an emoji never counts twice). */
export function charLength(input: string): number {
  return [...input].length
}

export function isYearToken(token: string): boolean {
  return /^(19|20)\d{2}$/.test(token)
}
