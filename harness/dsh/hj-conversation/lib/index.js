// HaxJobs fork (Plan 033): the host half is DSH's shipped @deepseek-ai/dsh-client-ui-conversation host entry, with its
// one import (@deepseek-ai/schemastery) read from the installed DSH beside the running binary, as the retired 018.5
// fork did: the fork has no runtime dependencies of its own and is mounted by file URL from this checkout.
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
const appDir = process.env.DSH_APP || dirname(process.execPath);
const z = (await import(pathToFileURL(join(appDir, "resources", "app.asar", "node_modules", "@deepseek-ai", "schemastery", "lib", "index.mjs")).href)).default;
//#region lib/types/submission-settings.js
/** Busy-Enter preference stored in the Host user-settings document. */
/** Settings namespace owned by the conversation plugin. */
const CONVERSATION_SETTINGS_NAMESPACE = "hj-conversation";
/** Field carrying the delivery mode for plain Enter while an agent is busy. */
const BUSY_ENTER_FIELD = "busyEnter";
/** Busy-Enter behaviors accepted at settings and input boundaries. */
const BUSY_ENTER_BEHAVIORS = ["queue", "steer"];
/** Default preserves Enter-as-Queue for running conversations. */
const DEFAULT_BUSY_ENTER_BEHAVIOR = "queue";
/** Durable conversation schema; also the wire envelope the browser scope validates against. */
const ConversationSettingsFields = { [BUSY_ENTER_FIELD]: z.union([...BUSY_ENTER_BEHAVIORS]).default(DEFAULT_BUSY_ENTER_BEHAVIOR) };
z.object(ConversationSettingsFields);
//#endregion
//#region lib/types/index.js
/** Live preferences projected to the browser. */
const Config = z.object({
	[BUSY_ENTER_FIELD]: ConversationSettingsFields[BUSY_ENTER_FIELD].volatile(),
	maxConcurrentFileUploads: z.natural().min(1).default(2).volatile()
});
/** Register browser conversation preferences.
* @param ctx Plugin context used for optional settings presentation.
*/
function apply(ctx) {
	ctx.inject(["settings"], (child) => {
		child.effect(() => child.settings.configure({ auto: false }, ctx.fiber));
	});
}
//#endregion
export { BUSY_ENTER_BEHAVIORS, BUSY_ENTER_FIELD, CONVERSATION_SETTINGS_NAMESPACE, Config, DEFAULT_BUSY_ENTER_BEHAVIOR, apply };
