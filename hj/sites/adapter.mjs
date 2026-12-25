// Plan 024: the adapter contract every platform shares, pure over accessibility trees. A platform module
// (hj/sites/ashby.mjs and the rest) binds these to its own page shapes; the plugin runs the steps through the browser
// tools, and nothing here touches a browser, a file or the campaign.

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const norm = (s) => clean(s).replace(/^[*\s]+/, '').replace(/[\s*:]+$/, '')

/** The label as a form shows it, without its required star (before or after), closing colon and runs of spaces. */
export const labelOf = (s) => norm(s)

const truthy = (v) => v === true || /^(yes|y|true|1)$/i.test(String(v ?? '').trim())
const yesNo = (v) => {
  if (v === true) return 'Yes'
  if (v === false) return 'No'
  const s = clean(v)
  return /^(yes|y|true)$/i.test(s) ? 'Yes' : /^(no|n|false|none|nothing|not applicable|n\/a)$/i.test(s) ? 'No' : s
}

// A control whose own name is a placeholder takes its question from the text above it (Ashby names every dropdown
// "Start typing...", 9 December). A Yes or No button, or a radio outside a radiogroup, is an option of that question.
const PLACEHOLDER = /^(start typing|type to search|search|select|choose|please select|select an option|select\.\.\.)?\.*$/i
const OPTION_BUTTON = /^(yes|no|prefer not to say|i prefer not to answer)$/i
const CV_NAME = /\b(resume|cv|curriculum vitae)\b/i
const isText = (role) => role === 'StaticText' || role === 'text' || role === 'paragraph' || role === 'LabelText'

/** Every field on the page, in tree order, and which kind of page it is. */
export function readForm(input) {
  const root = input?.root ?? input
  let fields = []
  const names = []
  // The texts since the last control. The question is the text just before a required star, else the last one that
  // asks something, else the last short one (help text and section introductions are longer).
  let texts = []
  let group = null
  const questionOf = () => {
    const star = texts.findIndex((x, i) => i > 0 && x === '*')
    const body = texts.filter((x) => x !== '*')
    const q = star > 0 ? texts[star - 1] : [...body].reverse().find((x) => /\?$/.test(x)) ?? [...body].reverse().find((x) => x.length <= 120) ?? body[0] ?? null
    return { question: q ? clean(q) : null, required: star > 0 }
  }
  const control = () => { texts = []; group = null }
  const optionOf = (node, ref, label, role) => {
    const checked = node.props?.checked === true || node.props?.pressed === true || node.props?.selected === true
    if (!texts.length && group && group.role === role) { group.options.push({ ref, label, checked }); return }
    const { question, required } = questionOf()
    texts = []
    if (!question) { group = null; return }
    group = { ref, label: question, kind: 'yes_no', role, required, options: [{ ref, label, checked }] }
    fields.push(group)
  }
  const walk = (node, inGroup = false) => {
    if (!node || typeof node !== 'object') return
    const role = String(node.role ?? '')
    const props = node.props ?? {}
    const ref = node.ref ?? node.uid
    const label = clean(node.name)
    if (label) names.push(label)
    if (isText(role) && label) texts.push(label)
    const asked = PLACEHOLDER.test(label) || !label ? questionOf() : { question: null, required: false }
    const question = asked.question
    const questionRequired = asked.required
    const named = label && !PLACEHOLDER.test(label) ? label : (question ?? '')
    // The snapshot renderer hides the file prop, so a button named for the CV is an upload too.
    const fileButton = ref && (role === 'button' || role === 'link') && (props.file === true || /^(resume|cv|curriculum vitae|upload|attach|document|choose file)\b/i.test(label) || CV_NAME.test(label))
    // A field the accessibility tree gives no name cannot be answered or read back; the real pages carry a few hidden
    // inputs like that. Skip them rather than ask a blank question.
    if (ref && role === 'button' && OPTION_BUTTON.test(label) && !fileButton) {
      optionOf(node, ref, label, 'button')
    } else if (ref && role === 'radio' && !inGroup) {
      optionOf(node, ref, label, 'radio')
    } else if (fileButton) {
      if (label) fields.push({ ref, label, kind: 'file', required: props.required === true, value: props.value ?? '' })
      control()
    } else if (ref && role === 'spinbutton') {
      if (named) fields.push({ ref, label: named, kind: 'number', required: props.required === true || (named !== label && questionRequired), value: props.value ?? '' })
      control()
    } else if (ref && (role === 'textbox' || role === 'searchbox')) {
      if (named) fields.push({ ref, label: named, kind: props.multiline === true ? 'textarea' : 'text', required: props.required === true, value: props.value ?? '' })
      control()
    } else if (ref && (role === 'combobox' || role === 'listbox')) {
      const options = (node.children ?? []).filter((c) => c?.role === 'option').map((c) => ({ ref: c.ref ?? c.uid, label: clean(c.name) }))
      if (named) fields.push({ ref, label: named, kind: 'choice', required: props.required === true || (named !== label && questionRequired), value: props.value ?? '', options })
      control()
    } else if (ref && role === 'checkbox') {
      if (label) fields.push({ ref, label, kind: 'checkbox', required: props.required === true, checked: props.checked === true })
      control()
    } else if (ref && role === 'radiogroup') {
      const options = (node.children ?? []).filter((c) => c?.role === 'radio')
        .map((c) => ({ ref: c.ref ?? c.uid, label: clean(c.name), checked: c.props?.checked === true }))
      if (label) fields.push({ ref, label, kind: 'yes_no', required: props.required === true, options })
      control()
      return
    }
    for (const child of node.children ?? []) walk(child, inGroup || role === 'radiogroup')
  }
  walk(root)
  // Several upload controls (an autofill box beside the real one): the one named for the CV is the CV field.
  const files = fields.filter((f) => f.kind === 'file')
  if (files.some((f) => CV_NAME.test(f.label))) fields = fields.filter((f) => f.kind !== 'file' || CV_NAME.test(f.label))
  let page = 'unknown'
  if (fields.length) page = 'form'
  else {
    const text = names.join(' | ')
    if (/thank you|application (was )?(submitted|received)|we('| ha)ve received|application complete/i.test(text)) page = 'success'
    else if (/review|check your (answers|application)/i.test(text)) page = 'review'
  }
  return { page, fields }
}

/** What a field already holds when the page opens, or null. A dropdown's own prompt ("Please Select") is not an answer. */
export function heldValue(field) {
  if (field?.kind === 'yes_no') return field.options?.find((o) => o.checked)?.label ?? null
  if (field?.kind === 'checkbox') return null
  const value = clean(field?.value)
  if (!value || (field.kind === 'choice' && (PLACEHOLDER.test(value) || /^(-+|(please )?(select|choose)( an? option| one)?\.*)$/i.test(value)))) return null
  return value
}

/** The button that sends the form: a button named Submit first, never a progress link that only mentions it. */
export function submitControl(nodes = []) {
  const named = nodes.filter(isSubmitLike)
  return named.find((n) => n.role === 'button' && /^(submit|submit (my |your )?application|send application)$/i.test(clean(n.name))) ?? named.find((n) => n.role === 'button') ?? named[0] ?? null
}

const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'for', 'and', 'or', 'i', 'am', 'is', 'be'])
const plain = (s) => clean(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

/** The option an answer means: the same words, an option holding the answer, or the longest option the answer holds. */
export function pickOption(options = [], wanted) {
  const w = plain(wanted)
  if (!w) return null
  const list = options.filter((o) => plain(o.label))
  const exact = list.find((o) => plain(o.label) === w)
  if (exact) return exact
  const holds = list.find((o) => new RegExp(`\\b${w}\\b`).test(plain(o.label)))
  if (holds) return holds
  const held = list.filter((o) => new RegExp(`\\b${plain(o.label)}\\b`).test(w)).sort((a, b) => plain(b.label).length - plain(a.label).length)
  if (held[0]) return held[0]
  // The same meaning in other words: every word of the option is in the answer ("Immediately available" for
  // "Available to start immediately.").
  const words = new Set(w.split(' '))
  // A word counts when it is in the answer, or is the start (six letters or more) of a word there: Christian, Christianity.
  const has = (x) => words.has(x) || (x.length >= 6 && [...words].some((y) => y.startsWith(x)))
  const same = list.filter((o) => { const ow = plain(o.label).split(' ').filter((x) => !STOP.has(x)); return ow.length && ow.every(has) })
    .sort((a, b) => plain(b.label).length - plain(a.label).length)
  if (same[0]) return same[0]
  if (/^(none|nothing|false|n a|not applicable)$/.test(w)) return list.find((o) => plain(o.label) === 'no') ?? null
  return null
}

/** On a posting page, the control that opens its application form; never a Submit. */
export function entryOf(input) {
  const root = input?.root ?? input
  let found = null
  const walk = (node) => {
    if (found || !node || typeof node !== 'object') return
    const role = String(node.role ?? '')
    const name = clean(node.name)
    if ((role === 'tab' || role === 'link' || role === 'button') && (node.ref ?? node.uid) && /^(application|apply|apply now|apply for this (job|role|position)|i'?m interested)$/i.test(name) && !/submit/i.test(name)) found = node.ref ?? node.uid
    for (const child of node.children ?? []) walk(child)
  }
  walk(root)
  return found
}

/** What to do for each field: fill, select, click or upload, plus the questions no answer covered. */
export function planFill(fields, answers = {}) {
  const byNormal = new Map(Object.entries(answers ?? {}).map(([k, v]) => [norm(k), v]))
  const answerFor = (label) => (Object.prototype.hasOwnProperty.call(answers ?? {}, label) ? answers[label] : byNormal.get(norm(label)))
  const steps = []
  const questions = []
  const blank = []
  for (const field of fields) {
    const answer = answerFor(field.label)
    const has = Array.isArray(answer) ? answer.some((x) => String(x ?? '').trim() !== '') : answer !== undefined && answer !== null && String(answer).trim() !== ''
    if (field.kind === 'file') {
      if (has && typeof answer === 'string') steps.push({ ref: field.ref, label: field.label, action: 'upload', value: answer })
      else questions.push(field.label)
      continue
    }
    if (!has) {
      // An explicitly empty answer means leave it blank; a missing one is a question. A checkbox is left to boxes().
      if (answer !== undefined) continue
      // A required field with no answer is a question; an optional one stays blank and is listed, never guessed.
      if (field.kind !== 'checkbox' && heldValue(field) === null) (field.required ? questions : blank).push(field.label)
      continue
    }
    if (field.kind === 'number') {
      // A number field takes a number; a sentence for it is the person's to answer (rule 1, salary).
      if (/^-?\d[\d,]*(\.\d+)?$/.test(String(answer).trim())) steps.push({ ref: field.ref, label: field.label, action: 'fill', value: String(answer).replace(/,/g, '') })
      else questions.push(field.label)
    } else if (field.kind === 'text' || field.kind === 'textarea') {
      // A yes/no fact asked as text ("Do you need any adjustments?") is written as a word, never "false".
      const value = Array.isArray(answer) ? answer.find((x) => String(x ?? '').trim()) : typeof answer === 'boolean' ? (answer ? 'Yes' : 'No') : answer
      steps.push({ ref: field.ref, label: field.label, action: 'fill', value: String(value) })
    } else if (field.kind === 'choice') {
      // An ordered list ("Prefer not to say" first, then the fact) is tried in order against the options shown.
      steps.push({ ref: field.ref, label: field.label, action: 'select', value: Array.isArray(answer) ? answer.filter((x) => String(x ?? '').trim()).map(String) : String(answer) })
    } else if (field.kind === 'checkbox') {
      // Only a true answer clicks; a false one leaves the box as it is.
      if (truthy(answer)) steps.push({ ref: field.ref, label: field.label, action: 'click', value: true })
    } else if (field.kind === 'yes_no') {
      let option = null
      for (const each of Array.isArray(answer) ? answer : [answer]) {
        const wanted = yesNo(each)
        option = (field.options ?? []).find((o) => o.label.toLowerCase() === String(wanted).toLowerCase()) ?? pickOption(field.options ?? [], wanted)
        if (option) break
      }
      if (option) steps.push({ ref: option.ref, label: field.label, action: 'click', value: option.label })
      else questions.push(field.label)
    } else {
      questions.push(field.label)
    }
  }
  return { steps, questions, blank }
}

/** What each step typed against what the page shows now. */
export function readBack(input, steps = []) {
  const root = input?.root ?? input
  const byRef = new Map()
  const byLabel = new Map()
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (node.ref ?? node.uid) byRef.set(node.ref ?? node.uid, node)
    const label = clean(node.name)
    if (label && !byLabel.has(label)) byLabel.set(label, node)
    for (const child of node.children ?? []) walk(child)
  }
  walk(root)
  // A control named by the question above it ("Start typing...") is found through the form's own reading.
  const fields = readForm(root).fields
  const fieldOf = (label) => fields.find((f) => clean(f.label) === clean(label) || norm(f.label) === norm(label))
  return steps.map((step) => {
    const field = fieldOf(step.label)
    if (field?.kind === 'yes_no' && field.role === 'button') {
      // Option buttons: chosen when the page marks one; when it marks none, the click cannot be proved either way.
      const marked = field.options.find((o) => o.checked)
      if (!marked) return { ref: step.ref, label: step.label, typed: step.value, shown: null, ok: null, unverified: true }
      return { ref: step.ref, label: step.label, typed: step.value, shown: marked.label, ok: clean(marked.label) === clean(step.value) }
    }
    if (field?.kind === 'yes_no' && field.role === 'radio') {
      const marked = field.options.find((o) => o.checked)
      return { ref: step.ref, label: step.label, typed: step.value, shown: marked?.label ?? null, ok: !!marked && clean(marked.label) === clean(step.value) }
    }
    if (field && (field.kind === 'choice' || field.kind === 'number') && !byRef.get(step.ref)) {
      const shown = String(field.value ?? '')
      return { ref: step.ref, label: step.label, typed: step.value, shown, ok: norm(shown) === norm(step.value) }
    }
    // A new snapshot renumbers every uid, so a step's old ref may be gone: fall back to the field's label.
    const refNode = byRef.get(step.ref)
    const byName = byLabel.get(clean(step.label))
    const label = step.label ?? clean(refNode?.name ?? byName?.name)
    const typed = step.value
    if (step.action === 'click' && (refNode?.role === 'radio' || !refNode)) {
      const group = refNode?.role === 'radio' ? byName : byName
      const radio = refNode?.role === 'radio' ? refNode : (group?.children ?? []).find((c) => c?.role === 'radio' && c?.props?.checked)
      const checked = radio?.props?.checked === true
      const shown = checked ? clean(radio.name) : null
      const want = clean(shown) === clean(typed) || refNode?.role === 'radio' && clean(refNode.name) === clean(typed)
      if (!group && !refNode) return { ref: step.ref, label, typed, shown: null, ok: false }
      if (group?.children?.some((c) => c?.role === 'radio')) return { ref: step.ref, label, typed, shown, ok: checked && want }
    }
    const node = refNode ?? (field ? byRef.get(field.ref) : null) ?? byName
    if (step.action === 'upload') {
      const shown = String(node?.props?.value ?? '')
      const base = String(typed).split(/[\\/]/).pop()
      return { ref: step.ref, label, typed, shown, ok: shown === base || shown.includes(base) }
    }
    if (step.action === 'click' && node?.role === 'checkbox') {
      const checked = node?.props?.checked === true
      return { ref: step.ref, label, typed, shown: checked, ok: checked === (typed === true) }
    }
    if (step.action === 'click' && (node?.role === 'radio' || node?.children?.some((c) => c?.role === 'radio'))) {
      const group = node?.role === 'radio' ? byLabel.get(clean(node.name)) : node
      const checked = (group?.children ?? []).find((c) => c?.role === 'radio' && c?.props?.checked)
      const chosen = node?.role === 'radio' && node?.props?.checked ? clean(node.name) : checked ? clean(checked.name) : null
      return { ref: step.ref, label, typed, shown: chosen, ok: chosen === clean(typed) }
    }
    const shown = String(node?.props?.value ?? '')
    return { ref: step.ref, label, typed, shown, ok: norm(typed) === norm(shown) }
  })
}

/** A click that would submit: the plugin makes it only on the submit: true path, after a clean read-back. */
export function isSubmitLike(node) {
  const role = String(node?.role ?? '')
  if (role !== 'button' && role !== 'link') return false
  return /submit|send application|apply now|finish/i.test(String(node?.name ?? ''))
}

/**
 * The boxes an adapter may tick by itself, the declarations staged for the owner's review (Plan 038 S6), and the
 * declarations that always go to the person. `tick` is auto + review for the existing auto path; `auto` are factual
 * confirmations the pack holds (right to work, eligible to work, minimum age); `review` are terms/privacy/consent/
 * truth declarations that `review_declarations: true` stages for the owner; `person` bind the person (credit/fraud,
 * licence/scheme eligibility, contract, fee, guarantee) and always stop.
 */
export function boxes(fields) {
  const auto = []
  const review = []
  const person = []
  for (const field of fields) {
    if (field.kind !== 'checkbox') continue
    const label = clean(field.label)
    if (/credit|fraud|licen[cs]e|scheme|contract|fee|guarantee/i.test(label)) person.push(field.label)
    else if (/privacy|terms|conditions|consent|true and accurate|minimum age|declaration|i declare|right to work|eligible to work/i.test(label) && !/marketing|third.party|newsletter|job alerts|partner|future opportunit|contact me about|talent pool/i.test(label)) {
      if (/privacy|terms|conditions|consent|true and accurate|declaration|i declare/i.test(label)) review.push(field.ref)
      else auto.push(field.ref)
    }
  }
  return { auto, review, person, tick: [...auto, ...review] }
}

const unquote = (s) => {
  const m = String(s).match(/^"((?:[^"\\]|\\.)*)"/)
  if (!m) return [null, String(s)]
  try { return [JSON.parse(`"${m[1]}"`), String(s).slice(m[0].length)] } catch { return [m[1], String(s).slice(m[0].length)] }
}

/**
 * The browser's rendered snapshot text back into a tree: uid, role, name and props, with indentation as depth.
 * The plugin needs this because the browser tools return text, and the adapter works on the tree.
 */
export function parseSnapshot(text) {
  const lines = String(text ?? '').split('\n').filter((line) => line.includes('uid='))
  const nodes = []
  for (const line of lines) {
    const lead = line.match(/^\s*/)[0].length
    const depth = Math.floor(lead / 2)
    const after = line.slice(lead).replace(/^uid=(\S+)\s*/, '')
    const uid = line.slice(lead).match(/^uid=(\S+)/)?.[1]
    if (!uid) continue
    let rest = after
    let role = 'StaticText'
    if (!rest.startsWith('"')) {
      const roleMatch = rest.match(/^([A-Za-z][A-Za-z0-9]*)\s*/)
      if (roleMatch) { role = roleMatch[1]; rest = rest.slice(roleMatch[0].length) }
    }
    const [name, tail] = unquote(rest)
    const props = {}
    for (const m of tail.matchAll(/([A-Za-z_][\w-]*)=("(?:[^"\\]|\\.)*"|\S+)/g)) {
      const [, key, raw] = m
      if (raw.startsWith('"')) { try { props[key] = JSON.parse(raw) } catch { props[key] = raw.slice(1, -1) } } else props[key] = raw
    }
    for (const flag of ['required', 'multiline', 'file', 'checked', 'disabled', 'readonly', 'focused', 'expanded', 'selected', 'pressed']) {
      if (new RegExp(`(^|\\s)${flag}(\\s|$)`).test(tail) && props[flag] === undefined) props[flag] = true
    }
    nodes.push({ ref: uid, role, name: name ?? '', props, depth, children: [] })
  }
  if (!nodes.length) return { root: null, nodes: [] }
  const root = nodes[0]
  const stack = [root]
  for (const node of nodes.slice(1)) {
    while (stack.length > 1 && stack.at(-1).depth >= node.depth) stack.pop()
    stack.at(-1).children.push(node)
    stack.push(node)
  }
  return { root, nodes }
}
