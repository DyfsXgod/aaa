import assert from 'node:assert/strict'
import test from 'node:test'
import {
  remainingResendCooldown,
  startResendCooldown,
  tickResendCooldown,
} from '../src/lib/resendCooldown.ts'
import { getFavoritesSyncNotice } from '../src/lib/favoritesSyncNotice.ts'

test('resend cooldown is bound to the normalized email and expires after tick', () => {
  const started = startResendCooldown(' Fan@Example.com ', 60)
  assert.ok(started)
  assert.equal(remainingResendCooldown(started, 'fan@example.com'), 60)
  assert.equal(remainingResendCooldown(started, 'FAN@EXAMPLE.COM '), 60)
  assert.equal(remainingResendCooldown(started, 'other@example.com'), 0)

  const afterTick = tickResendCooldown(started)
  assert.equal(remainingResendCooldown(afterTick, 'fan@example.com'), 59)

  let state = started
  for (let index = 0; index < 60; index += 1) state = tickResendCooldown(state)
  assert.equal(state, null)
  assert.equal(startResendCooldown('', 60), null)
})

test('Favorites sync notice is shown only to signed-in users with a sync error and offers retry', () => {
  assert.equal(getFavoritesSyncNotice(false, false), null)
  assert.equal(getFavoritesSyncNotice(true, true), null)
  assert.deepEqual(getFavoritesSyncNotice(true, false), {
    messageKey: 'favorites.syncError',
    retryKey: 'favorites.retrySync',
  })
})
