// Plan 024: the adapter contract every platform shares, pure over accessibility trees. A platform module
// (hj/sites/ashby.mjs and the rest) binds these to its own page shapes; the plugin runs the steps through the browser
// tools, and nothing here touches a browser, a file or the campaign.

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const norm = (s) => clean(s).replace(/\s*\*+$/, '').trim()

/** The label as a form shows it, with a required star and runs of spaces removed. */
export const labelOf = (s) => norm(s)

const truthy = (v) => v === true || /^(yes|y|true|1)$/i.test(String(v ?? '').trim())
const yesNo = (v) => {
  if (v === true) return 'Yes'
  if (v === false) return 'No'
  const s = clean(v)
  return /^(yes|y|true)$/i.test(s) ? 'Yes' : /^(no|n|false)$/i.test(s) ? 'No' : s
}

/** Every field on the page, in tree order, and which kind of page it is. */
export function readForm(input) {
  const root = input?.root ?? input
  const fields = []
  const names = []
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    const role = String(node.role ?? '')
    const props = node.props ?? {}
    const ref = node.ref ?? node.uid
    const label = clean(node.name)
    if (label) names.push(label)
    // The snapshot renderer hides the file prop, so a button named for the CV is an upload too.
    const fileButton = ref && (role === 'button' || role === 'link') && (props.file === true || /^(resume|cv|curriculum vitae|upload|attach|document)\b/i.test(label) || /\b(cv|resume)\b/i.test(label))
    // A field the accessibility tree gives no name cannot be answered or read back; the real pages carry a few hidden
    // inputs like that. Skip them rather than ask a blank question.
    if (fileButton) {
      if (label) fields.push({ ref, label, kind: 'file', required: props.required === true, value: props.value ?? '' })
    } else if (ref && (role === 'textbox' || role === 'searchbox' || role === 'spinbutton')) {
      if (label) fields.push({ ref, label, kind: props.multiline === true ? 'textarea' : 'text', required: props.required === true, value: props.value ?? '' })
    } else if (ref && (role === 'combobox' || role === 'listbox')) {
      if (label) fields.push({ ref, label, kind: 'choice', required: props.required === true, value: props.value ?? '', options: [] })
    } else if (ref && role === 'checkbox') {
      if (label) fields.push({ ref, label, kind: 'checkbox', required: props.required === true, checked: props.checked === true })
    } else if (ref && role === 'radiogroup') {
      const options = (node.children ?? []).filter((c) => c?.role === 'radio')
        .map((c) => ({ ref: c.ref ?? c.uid, label: clean(c.name), checked: c.props?.checked === true }))
      if (label) fields.push({ ref, label, kind: 'yes_no', required: props.required === true, options })
    }
    for (const child of node.children ?? []) walk(child)
  }
  walk(root)
  let page = 'unknown'
  if (fields.length) page = 'form'
  else {
    const text = names.join(' | ')
    if (/thank you|application (was )?(submitted|received)|we('| ha)ve received|application complete/i.test(text)) page = 'success'
    else if (/review|check your (answers|application)/i.test(text)) page = 'review'
  }
  return { page, fields }
}

/** What to do for each field: fill, select, click or upload, plus the questions no answer covered. */
export function planFill(fields, answers = {}) {
  const byNormal = new Map(Object.entries(answers ?? {}).map(([k, v]) => [norm(k), v]))
  const answerFor = (label) => (Object.prototype.hasOwnProperty.call(answers ?? {}, label) ? answers[label] : byNormal.get(norm(label)))
  const steps = []
  const questions = []
  for (const field of fields) {
    const answer = answerFor(field.label)
    const has = answer !== undefined && answer !== null && String(answer).trim() !== ''
    if (field.kind === 'file') {
      if (has && typeof answer === 'string') steps.push({ ref: field.ref, label: field.label, action: 'upload', value: answer })
      else questions.push(field.label)
      continue
    }
    if (!has) {
      // An explicitly empty answer means leave it blank; a missing one is a question. A checkbox is left to boxes().
      if (answer !== undefined) continue
      if (field.kind !== 'checkbox' && !field.value) questions.push(field.label)
      continue
    }
    if (field.kind === 'text' || field.kind === 'textarea') {
      steps.push({ ref: field.ref, label: field.label, action: 'fill', value: String(answer) })
    } else if (field.kind === 'choice') {
      steps.push({ ref: field.ref, label: field.label, action: 'select', value: String(answer) })
    } else if (field.kind === 'checkbox') {
      // Only a true answer clicks; a false one leaves the box as it is.
      if (truthy(answer)) steps.push({ ref: field.ref, label: field.label, action: 'click', value: true })
    } else if (field.kind === 'yes_no') {
      const wanted = yesNo(answer)
      const option = (field.options ?? []).find((o) => o.label.toLowerCase() === wanted.toLowerCase())
      if (option) steps.push({ ref: option.ref, label: field.label, action: 'click', value: option.label })
      else questions.push(field.label)
    } else {
      questions.push(field.label)
    }
  }
  return { steps, questions }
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
  return steps.map((step) => {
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
    const node = refNode ?? byName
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

/** The boxes an adapter may tick by itself, and the declarations that go to the person. */
export function boxes(fields) {
  const tick = []
  const person = []
  for (const field of fields) {
    if (field.kind !== 'checkbox') continue
    const label = clean(field.label)
    // A right-to-work confirmation is a fact the pack holds; a scheme or licence eligibility, a credit check,
    // a contract or a fee is the person's (Plan 024 Global constraints, from rules 6, 7 and 19).
    if (/credit|fraud|licen[cs]e|scheme|contract|fee|guarantee/i.test(label)) person.push(field.label)
    else if (/privacy|terms|conditions|consent|true and accurate|minimum age|declaration|right to work|eligible to work/i.test(label) && !/marketing|third.party|newsletter|job alerts|partner|future opportunit|contact me about|talent pool/i.test(label)) tick.push(field.ref)
  }
  return { tick, person }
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
    for (const flag of ['required', 'multiline', 'file', 'checked', 'disabled', 'readonly']) {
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
