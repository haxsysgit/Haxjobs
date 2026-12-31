#!/usr/bin/env node
// Link this checkout's HaxJobs packages under node_modules/@haxjobs so source code and tests can import them
// by their published names, the same names a tarball install uses. The links live in the ignored node_modules
// folder; nothing is published or installed globally.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WORKSPACE_PACKAGES, linkWorkspacePackages } from '../harness/dsh/bin/package-links.mjs'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export const PACKAGES = WORKSPACE_PACKAGES

/** Create or refresh every package link in `root`. Returns the names it wrote. */
export function linkPackages({ root = REPO } = {}) {
  return linkWorkspacePackages({ root })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wrote = linkPackages()
  console.log(wrote.length ? `linked ${wrote.length} package(s): ${wrote.join(', ')}` : 'package links are current')
}
