/**
 * HaxJobs (Plan 047; owner, 22 December): Shift+Enter carries a list on. After "1. words" the new line starts "2. ",
 * after "- words" it starts "- "; on an empty item it ends the list. Numbers further down move along by one.
 */
import { $getSelection, $isLineBreakNode, $isRangeSelection, $isTextNode, type LexicalNode } from 'lexical'
import { $isQuoteNode } from './QuoteNode.tsx'

const ITEM = /^(\s*)(?:(\d{1,3})([.)])|([-*\u2022]))(\s+)(.*)$/

/** Continue or end the list item the caret is in; false when it is not in one. Runs inside an editor update. */
export function $continueList(): boolean {
  const selection = $getSelection()
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false
  const node = selection.anchor.getNode()
  if (!$isTextNode(node)) return false
  const caret = selection.anchor.offset
  let line = node.getTextContent().slice(0, caret)
  let previous: LexicalNode | null = node.getPreviousSibling()
  while (!line.includes('\n') && previous !== null && !$isLineBreakNode(previous) && !$isQuoteNode(previous)) {
    line = previous.getTextContent() + line
    previous = previous.getPreviousSibling()
  }
  line = line.slice(line.lastIndexOf('\n') + 1)
  const item = ITEM.exec(line)
  if (item === null) return false
  const [, indent = '', digits, mark = '', bullet = '', gap = ' ', words = ''] = item
  if (words.trim() === '') {
    if (line.length > caret) return false
    node.spliceText(caret - line.length, line.length, '', true)
    return true
  }
  const next = digits === undefined ? 0 : Number(digits) + 1
  selection.insertLineBreak()
  selection.insertText(digits === undefined ? `${indent}${bullet}${gap}` : `${indent}${next}${mark}${gap}`)
  if (digits !== undefined) $renumberAfter(indent, next)
  return true
}

/** The items after the caret's line that carried on the old count move up by one. */
function $renumberAfter(indent: string, from: number): void {
  const selection = $getSelection()
  if (!$isRangeSelection(selection)) return
  let expected = from, lineStart = false
  for (let node = selection.anchor.getNode().getNextSibling(); node !== null; node = node.getNextSibling()) {
    if ($isLineBreakNode(node)) { lineStart = true; continue }
    if (!lineStart) continue
    lineStart = false
    const item = $isTextNode(node) ? /^(\s*)(\d{1,3})([.)]\s)/.exec(node.getTextContent()) : null
    if (item === null || !$isTextNode(node) || item[1] !== indent || Number(item[2]) !== expected) return
    expected += 1
    node.setTextContent(`${indent}${expected}${item[3]}${node.getTextContent().slice(item[0].length)}`)
  }
}
