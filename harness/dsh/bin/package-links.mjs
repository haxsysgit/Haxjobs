// package-links.mjs: put the checkout's packages under node_modules/@haxjobs, so source code, tests and
// version copies can import them by the published names without a publish or a global install.
import { existsSync, lstatSync, mkdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

export const WORKSPACE_PACKAGES = Object.freeze({
  '@haxjobs/skills': '.agents',
  '@haxjobs/hj': 'hj',
  '@haxjobs/hax-browser': 'harness/browser',
  '@haxjobs/dsh-runtime': 'harness/dsh',
  '@haxjobs/dsh-haxjobs': 'harness/dsh/haxjobs',
  '@haxjobs/dsh-hax': 'harness/dsh/hax',
  '@haxjobs/dsh-haxjobs-web': 'harness/dsh/haxjobs-web',
  '@haxjobs/dsh-hj-conversation': 'harness/dsh/hj-conversation',
  '@haxjobs/dsh-hj-sidebar': 'harness/dsh/hj-sidebar',
  '@haxjobs/dsh-hj-policy': 'harness/dsh/hj-policy',
})

/** Create or refresh every package link in `root`. Returns the names it wrote. */
export function linkWorkspacePackages({ root }) {
  const base = join(root, 'node_modules', '@haxjobs')
  mkdirSync(base, { recursive: true })
  const wrote = []
  for (const [name, folder] of Object.entries(WORKSPACE_PACKAGES)) {
    const at = join(base, name.split('/')[1])
    const target = join('..', '..', folder)
    let current = null
    try { current = lstatSync(at)?.isSymbolicLink() ? readlinkSync(at) : null } catch { current = null }
    if (current === target) continue
    if (current !== null) rmSync(at, { force: true })
    else if (existsSync(at)) throw new Error(`link packages: ${at} is a real folder, not a link`)
    symlinkSync(target, at, 'junction')
    wrote.push(name)
  }
  return wrote
}
