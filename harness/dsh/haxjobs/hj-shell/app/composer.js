// HaxJobs' mini Markdown editor: list continuation and indentation are editor behaviour, not visible
// toolbar controls. The composer stays a plain text box; these helpers only decide what Shift+Enter and
// Tab do at the caret.

const ORDERED = /^(\s*)(\d+)([.)])\s+(.*)$/
const BULLET = /^(\s*)([-*+])\s+(.*)$/
const QUOTE = /^(\s*)>\s?(.*)$/

/** The line around the caret, without its newline. */
export function lineAt(text, caret) {
  const value = String(text ?? '')
  const at = Math.max(0, Math.min(Number(caret ?? value.length), value.length))
  const start = value.lastIndexOf('\n', at - 1) + 1
  return { start, line: value.slice(start, at) }
}

/** What Shift+Enter inserts: the next list item, or a plain newline. */
export function continueLine(text, caret) {
  const value = String(text ?? '')
  const at = Math.max(0, Math.min(Number(caret ?? value.length), value.length))
  const { start, line } = lineAt(value, at)
  const ordered = ORDERED.exec(line)
  if (ordered) {
    const [, indent, number, sep, body] = ordered
    if (!body.trim()) return { text: value.slice(0, start) + value.slice(at), caret: start, inserted: '' }
    return { text: value.slice(0, at) + '\n' + indent + (Number(number) + 1) + sep + ' ' + value.slice(at), caret: at + 1 + indent.length + String(Number(number) + 1).length + 2, inserted: 'next-number' }
  }
  const bullet = BULLET.exec(line)
  if (bullet) {
    const [, indent, mark, body] = bullet
    if (!body.trim()) return { text: value.slice(0, start) + value.slice(at), caret: start, inserted: '' }
    return { text: value.slice(0, at) + '\n' + indent + mark + ' ' + value.slice(at), caret: at + 1 + indent.length + 2, inserted: 'next-bullet' }
  }
  const quote = QUOTE.exec(line)
  if (quote) {
    const [, indent, body] = quote
    if (!body.trim()) return { text: value.slice(0, start) + value.slice(at), caret: start, inserted: '' }
    return { text: value.slice(0, at) + '\n' + indent + '> ' + value.slice(at), caret: at + 1 + indent.length + 2, inserted: 'next-quote' }
  }
  return { text: value.slice(0, at) + '\n' + value.slice(at), caret: at + 1, inserted: '' }
}

/** Tab at the caret, or over a selection: two spaces, never a focus jump. */
export function indentAt(text, start, end) {
  const value = String(text ?? '')
  const a = Math.max(0, Math.min(Number(start ?? 0), value.length))
  const b = Math.max(a, Math.min(Number(end ?? a), value.length))
  if (a === b) return { text: value.slice(0, a) + '  ' + value.slice(a), start: a + 2, end: a + 2 }
  const lineStart = value.lastIndexOf('\n', a - 1) + 1
  const block = value.slice(lineStart, b).split('\n').map((line) => '  ' + line).join('\n')
  return { text: value.slice(0, lineStart) + block + value.slice(b), start: a + 2, end: b + 2 * (value.slice(lineStart, b).split('\n').length) }
}

/** Shift+Tab: remove up to two spaces from the current line's start. */
export function outdentAt(text, start) {
  const value = String(text ?? '')
  const a = Math.max(0, Math.min(Number(start ?? 0), value.length))
  const lineStart = value.lastIndexOf('\n', a - 1) + 1
  const head = value.slice(lineStart)
  if (head.startsWith('  ')) return { text: value.slice(0, lineStart) + head.slice(2), caret: Math.max(lineStart, a - 2) }
  if (head.startsWith(' ')) return { text: value.slice(0, lineStart) + head.slice(1), caret: Math.max(lineStart, a - 1) }
  return { text: value, caret: a }
}
