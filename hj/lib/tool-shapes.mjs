// What a tool takes, in the few terms DSH can read (Plan 053b slice 3). DSH shows Hax each tool's inputs, but one check it does not know,
// such as a pattern on app_id, and it shows the whole tool as `unknown`: Hax then guesses. So a check DSH cannot read is said in words.
// DSH also rejects some combinations its subset cannot express, such as a constraint beside oneOf. Those are found here too.
// The tool itself still makes every check.
const READS = new Set(['type', 'oneOf', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const', 'description', 'title', 'default', 'examples'])
const WORDS = {
  pattern: (v) => `matching ${v}`,
  minimum: (v) => `${v} or more`, maximum: (v) => `${v} or less`,
  minItems: (v) => `at least ${v}`, maxItems: (v) => `at most ${v}`,
}
// These belong to one kind of value, so they go with it when a field may be one of several kinds.
const OWN = { object: ['properties', 'required', 'additionalProperties'], array: ['items'] }
const TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'])
const SCALAR = new Set(['string', 'number', 'integer', 'boolean', 'null'])
const BESIDE_ONE_OF = ['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const']

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const FITS = {
  object: isObject, array: Array.isArray, string: (v) => typeof v === 'string', number: (v) => typeof v === 'number' && Number.isFinite(v),
  integer: Number.isInteger, boolean: (v) => typeof v === 'boolean', null: (v) => v === null,
}
const fitsType = (v, type) => Boolean(FITS[type]?.(v))

/** Every place in a shape that DSH cannot read or rejects. */
export function unreadable(shape, at = 'input') {
  if (!isObject(shape)) return [`${at}: not an object schema`]
  const out = Object.keys(shape).filter((k) => !READS.has(k)).map((k) => `${at}: ${k}`)
  if (Array.isArray(shape.type)) out.push(`${at}: a list of types`)
  else if (shape.type !== undefined && !TYPES.has(shape.type)) out.push(`${at}: type ${JSON.stringify(shape.type)}`)
  if (shape.oneOf !== undefined) {
    if (!Array.isArray(shape.oneOf) || shape.oneOf.length < 2) out.push(`${at}: oneOf needs two or more branches`)
    for (const k of BESIDE_ONE_OF) if (k in shape) out.push(`${at}: ${k} beside oneOf`)
  }
  if (shape.required !== undefined) {
    const names = Array.isArray(shape.required) ? shape.required : []
    if (!Array.isArray(shape.required)) out.push(`${at}: required must be a list`)
    for (const name of names) if (!isObject(shape.properties) || !Object.hasOwn(shape.properties, name)) out.push(`${at}: required ${name} is not in properties`)
  }
  if (shape.additionalProperties !== undefined && typeof shape.additionalProperties !== 'boolean') out.push(`${at}: additionalProperties must be true or false`)
  if (shape.enum !== undefined) {
    if (!Array.isArray(shape.enum) || !shape.enum.length) out.push(`${at}: enum must be a non-empty list`)
    else for (const v of shape.enum) {
      if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) out.push(`${at}: enum has a list or object`)
      else if (typeof shape.type === 'string' && !fitsType(v, shape.type)) out.push(`${at}: enum value does not fit the type`)
    }
  }
  if (shape.const !== undefined) {
    if (shape.const !== null && !['string', 'number', 'boolean'].includes(typeof shape.const)) out.push(`${at}: const must be a simple value`)
    else if (typeof shape.type === 'string' && !fitsType(shape.const, shape.type)) out.push(`${at}: const does not fit the type`)
  }
  for (const [k, v] of Object.entries(shape.properties ?? {})) out.push(...unreadable(v, `${at}.${k}`))
  if (shape.items) out.push(...unreadable(shape.items, `${at}[]`))
  for (const s of shape.oneOf ?? []) out.push(...unreadable(s, at))
  return out
}

/** The same shape in terms DSH can read. A check with no words here is an error, so a new one is never lost without anyone knowing. */
export function plainShape(shape) {
  const out = {}, said = []
  for (const [k, v] of Object.entries(shape)) {
    if (k === 'properties') out.properties = Object.fromEntries(Object.entries(v).map(([name, s]) => [name, plainShape(s)]))
    else if (k === 'items') out.items = plainShape(v)
    else if (k === 'oneOf') out.oneOf = v.map(plainShape)
    else if (READS.has(k)) {
      if ((k === 'enum' || k === 'const') && Array.isArray(shape.type)) continue
      out[k] = v
    }
    else if (WORDS[k]) said.push(WORDS[k](v))
    else throw new Error(`tool shapes: no words for "${k}"`)
  }
  if (said.length) out.description = `${out.description ? `${out.description} ` : ''}(${said.join(', ')})`
  if (!Array.isArray(out.type)) return out
  if (out.oneOf) throw new Error('tool shapes: type and oneOf together')
  const { type, ...rest } = out
  const types = [...new Set(type)]
  const branches = []
  for (const t of types) {
    if (!TYPES.has(t)) throw new Error(`tool shapes: unknown type "${t}"`)
    const one = { type: t }
    for (const k of OWN[t] ?? []) if (k in rest) one[k] = rest[k]
    if (Array.isArray(shape.enum)) {
      const values = shape.enum.filter((v) => fitsType(v, t))
      if (!values.length) continue
      one.enum = values
    }
    if ('const' in shape) {
      if (!fitsType(shape.const, t)) continue
      one.const = shape.const
    }
    branches.push(one)
  }
  for (const k of [...Object.values(OWN).flat(), 'enum', 'const']) delete rest[k]
  if (!branches.length) throw new Error(`tool shapes: the type list ${JSON.stringify(type)} allows no value`)
  if (branches.length === 1) return { ...rest, ...branches[0] }
  return { ...rest, oneOf: branches }
}

/** Where a call does not fit a plain shape, by name. Empty when it fits. */
export function misfits(shape, value, at = '') {
  const here = at || 'input'
  if (shape.oneOf) return shape.oneOf.some((s) => !misfits(s, value, at).length) ? [] : [here]
  if (shape.type && !FITS[shape.type](value)) return [here]
  if (shape.enum && !shape.enum.includes(value)) return [here]
  if (shape.type === 'array') return shape.items ? value.flatMap((v, i) => misfits(shape.items, v, `${at}[${i}]`)) : []
  if (shape.type !== 'object') return []
  const name = (k) => (at ? `${at}.${k}` : k)
  return [
    ...(shape.required ?? []).filter((k) => value[k] === undefined).map(name),
    ...Object.entries(shape.properties ?? {}).flatMap(([k, s]) => (value[k] === undefined ? [] : misfits(s, value[k], name(k)))),
  ]
}
