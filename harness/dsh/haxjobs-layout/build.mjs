#!/usr/bin/env node
// build.mjs: builds @local/dsh-haxjobs-layout (Plan 018) from src/ into lib/client.js with the shared fork builder
// (harness/dsh/bin/fork-build.mjs). esbuild is pinned in package.json.
//
//   npm run build            (in harness/dsh/haxjobs-layout)
import { build } from "esbuild"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { main } from "../bin/fork-build.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))
/** Packages read from the installed DSH; the build copies each into .vendor/ before bundling. */
const FROM_DSH = ["@deepseek-ai/dsh-brand", "@deepseek-ai/dsh-client-locale", "@deepseek-ai/dsh-client-shortcuts", "@deepseek-ai/dsh-client-ui-renderer", "@deepseek-ai/dsh-client-ui-session", "@deepseek-ai/dsh-client-ui-theme"]
/** Build-time constants. */
const DEFINE = { "process.env.DSH_CLIENT_TITLE": JSON.stringify("HaxJobs") }

main(import.meta.url, { here: HERE, build, fromDsh: FROM_DSH, define: DEFINE })
