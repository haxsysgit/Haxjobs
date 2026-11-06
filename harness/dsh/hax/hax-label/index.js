// hax-label: the profile label in the Harness window (added 2026-11-04).
//
// The owner asked to see which profile a window belongs to without opening Settings. This
// bundle is installed in one profile only, so a label here is itself the answer.
//
// Two halves, one source of text:
// - this Host half reads the row's config (`config.label` in the bundle's cordis.patch.yml) and
//   publishes it to the page as `window.__HAX_PROFILE_LABEL__` before the browser boots;
// - the Client half (`client.js`) draws it in the resident conversation header.
//
// The text is configuration, never a runtime guess: nothing here reads the profile name, the
// environment, the working folder or the URL. A row without `label` draws no label and says so
// in the log, rather than falling back to a string written in code.
export const name = 'hax-label'

/** Page global carrying the configured label to the Client half. */
export const GLOBAL_NAME = '__HAX_PROFILE_LABEL__'

/**
 * Publish the row's configured label into every page this Host serves.
 * @param ctx - Host context; the label rides the webserver's index-injection table.
 * @param config - the Loader row's config; `label` is the text the header shows.
 */
export function apply(ctx, config) {
  const raw = config === undefined || config === null ? undefined : config.label
  const label = typeof raw === 'string' ? raw.trim() : ''
  if (label === '') {
    ctx.logger?.warn?.('hax-label: the row has no config.label, so the header label is not drawn')
    return
  }
  ctx.on('webserver/index-inject', (table) => {
    table.push({ kind: 'global', name: GLOBAL_NAME, value: { label } })
  })
}
