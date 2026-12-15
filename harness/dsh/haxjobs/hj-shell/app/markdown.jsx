import React, { useMemo, useRef, useState } from "react"

const TICK = String.fromCharCode(96)
const SAFE = /^(https?:|mailto:|#)/i
const safeHref = (href) => SAFE.test(String(href ?? "").trim()) ? String(href).trim() : null

function Inline({ text }) {
  const source = String(text ?? "")
  const out = []
  let at = 0
  let key = 0
  const re = new RegExp("(" + TICK + "[^" + TICK + "\\n]+" + TICK + "|\\*\\*[^*\\n]+\\*\\*|\\*[^*\\n]+\\*|_[^_\\n]+_|\\[[^\\]\\n]+\\]\\([^)\\n]+\\))", "g")
  let m
  while ((m = re.exec(source))) {
    if (m.index > at) out.push(source.slice(at, m.index))
    const token = m[0]
    if (token.startsWith(TICK)) out.push(<code key={key++} className="hx-md-code">{token.slice(1, -1)}</code>)
    else if (token.startsWith("**")) out.push(<strong key={key++}>{token.slice(2, -2)}</strong>)
    else if (token.startsWith("*") || token.startsWith("_")) out.push(<em key={key++}>{token.slice(1, -1)}</em>)
    else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      const href = link ? safeHref(link[2]) : null
      if (href) out.push(<a key={key++} href={href} target="_blank" rel="noreferrer noopener">{link[1]}</a>)
      else out.push(token)
    }
    at = m.index + token.length
  }
  if (at < source.length) out.push(source.slice(at))
  return out
}

const startsBlock = (line) => new RegExp("^\\s*(" + TICK + "{3}|#{1,6}\\s+|[-*+]\\s+|\\d+[.)]\\s+|>\\s?|---|\\*\\*\\*|\\|)").test(line)

const cellsOf = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((x) => x.trim())

function parseBlocks(src) {
  const xs = String(src ?? "").replace(/\r\n?/g, "\n").split("\n")
  const out = []
  let i = 0
  while (i < xs.length) {
    const line = xs[i]
    if (!line.trim()) { i++; continue }
    if (line.trim().startsWith(TICK.repeat(3))) {
      const fence = line.trim().slice(3).trim().split(/\s+/)
      const code = []
      i++
      while (i < xs.length && xs[i].trim() !== TICK.repeat(3)) { code.push(xs[i]); i++ }
      if (i < xs.length) i++
      out.push({ type: "code", lang: fence[0] || "text", meta: fence.slice(1).join(" "), code: code.join("\n") })
      continue
    }
    const h = /^\s*(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (h) { out.push({ type: "heading", level: h[1].length, text: h[2] }); i++; continue }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) { out.push({ type: "rule" }); i++; continue }
    if (/^\s*>/.test(line)) {
      const quote = []
      while (i < xs.length && /^\s*>/.test(xs[i])) { quote.push(xs[i].replace(/^\s*>\s?/, "")); i++ }
      out.push({ type: "quote", text: quote.join("\n") })
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < xs.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(xs[i + 1])) {
      const head = cellsOf(line)
      const rows = []
      i += 2
      while (i < xs.length && /^\s*\|.*\|\s*$/.test(xs[i])) { rows.push(cellsOf(xs[i])); i++ }
      out.push({ type: "table", head, rows })
      continue
    }
    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      const items = []
      while (i < xs.length && (ordered ? /^\s*\d+[.)]\s+/.test(xs[i]) : /^\s*[-*+]\s+/.test(xs[i]))) {
        items.push(xs[i].replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")); i++
      }
      out.push({ type: "list", ordered, items })
      continue
    }
    const para = [line]
    i++
    while (i < xs.length && xs[i].trim() && !startsBlock(xs[i])) { para.push(xs[i]); i++ }
    out.push({ type: "paragraph", text: para.join("\n") })
  }
  return out
}

function inlineLines(text) {
  const parts = String(text ?? "").split("\n")
  return parts.flatMap((part, i) => [<Inline key={"t" + i} text={part} />, i === parts.length - 1 ? null : <br key={"b" + i} />])
}

export function CodeBlock({ code = "", lang = "text", meta = "" }) {
  const [copied, setCopied] = useState(false)
  const [wrap, setWrap] = useState(false)
  const timer = useRef(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1400)
    } catch { /* the owner can select it */ }
  }
  return (
    <div className={"hx-code" + (wrap ? " wrap" : "")}>
      <div className="hx-code-head">
        <span className="hx-code-lang">{lang === "text" ? "code" : lang}{meta ? <span className="hx-code-meta"> {meta}</span> : null}</span>
        <span className="grow" />
        <button type="button" className="hx-code-btn" onClick={() => setWrap(!wrap)}>{wrap ? "No wrap" : "Wrap"}</button>
        <button type="button" className="hx-code-btn" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  )
}

export function Markdown({ text = "", compact = false }) {
  const blocks = useMemo(() => parseBlocks(text), [text])
  if (!text || !String(text).trim()) return null
  return (
    <div className={"hx-md" + (compact ? " compact" : "")}>
      {blocks.map((b, i) => {
        if (b.type === "code") return <CodeBlock key={i} code={b.code} lang={b.lang} meta={b.meta} />
        if (b.type === "heading") {
          const Tag = "h" + Math.min(6, Math.max(2, b.level))
          return <Tag key={i} className="hx-md-heading">{inlineLines(b.text)}</Tag>
        }
        if (b.type === "rule") return <hr key={i} className="hx-md-rule" />
        if (b.type === "quote") return <blockquote key={i} className="hx-md-quote">{inlineLines(b.text)}</blockquote>
        if (b.type === "table") return <div key={i} className="hx-md-tablewrap"><table className="hx-md-table"><thead><tr>{b.head.map((h, n) => <th key={n}>{inlineLines(h)}</th>)}</tr></thead><tbody>{b.rows.map((row, n) => <tr key={n}>{row.map((cell, m) => <td key={m}>{inlineLines(cell)}</td>)}</tr>)}</tbody></table></div>
        if (b.type === "list") {
          const Tag = b.ordered ? "ol" : "ul"
          return <Tag key={i} className="hx-md-list">{b.items.map((item, n) => <li key={n}>{inlineLines(item)}</li>)}</Tag>
        }
        return <p key={i} className="hx-md-p">{inlineLines(b.text)}</p>
      })}
    </div>
  )
}
