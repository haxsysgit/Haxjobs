// Plan 047 (hardcoded pass, items 16 to 19): what a check that could not run says to the person. The runner records
// the machine's reason ("DeepSeek Messages transport failed"); the person reads what happened, in one plain sentence.

/** One plain sentence for why a check could not run. */
export function failWords(reason) {
  const r = String(reason ?? '')
  if (/transport|connection|ECONN|ETIMEDOUT|network|fetch failed|socket|rate limit|status 5\d\d/i.test(r)) return 'Hax lost its connection to the model.'
  if (/took too long|timed out/i.test(r)) return 'The check took too long.'
  if (/without a record|ended without/i.test(r)) return 'The check stopped before it decided.'
  if (/no check brief|did not start|cannot start/i.test(r)) return 'The check could not start.'
  return 'The check stopped with an error.'
}
