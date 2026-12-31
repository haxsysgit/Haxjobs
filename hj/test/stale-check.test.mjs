// Plan 059: a deadline written with a weekday settles its year across New Year ("Sun 3 Jan." read on 31 December is
// next year), while an ordinary past deadline stays past.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { datesIn, staleReasons } from '../lib/stale-check.mjs'

test('059: a weekday beside a date settles its year, and a genuinely past deadline still says so', () => {
  const newYear = new Date('2026-12-31T12:00:00Z')
  assert.deepEqual(datesIn('Closes Sun 3 Jan.', newYear), ['2027-01-03'])
  assert.deepEqual(datesIn('Closes 3 Jan.', newYear), ['2026-01-03'])
  assert.deepEqual(datesIn('By 11 Dec', newYear), ['2026-12-11'])
  assert.deepEqual(datesIn('By 28 Dec', new Date('2027-01-05T12:00:00Z')), ['2026-12-28'])
  assert.deepEqual(
    staleReasons({ title: 'Warehouse Operative', say: 'Closes Sun 3 Jan.', due: '2027-01-03T00:00:00Z' }, newYear),
    [],
  )
  assert.deepEqual(
    staleReasons({ title: 'Warehouse Operative', say: 'Closes 3 Jan.', due: '2027-01-03T00:00:00Z' }, newYear),
    [],
    'a future due date settles a yearless deadline',
  )
  assert.match(
    staleReasons({ title: 'Old role', say: 'Closes Mon 7 Dec.' }, newYear)[0]?.words || '',
    /deadline, 7 Dec, has passed/,
  )
})
