// Plan 042 S6: the ATS feed parsers moved to hj/lib/feeds.mjs so the watch recipe reader and the old watch tower share
// one parser set. This file keeps the old import path working.
export * from '../../../hj/lib/feeds.mjs'
