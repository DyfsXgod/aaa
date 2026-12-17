import assert from 'node:assert/strict'
import test from 'node:test'
import { getFavoritesSyncNotice } from '../src/lib/favoritesSyncNotice.ts'

test('Favorites sync notice is shown only to signed-in users with a sync error and offers retry', () => {
  assert.equal(getFavoritesSyncNotice(false, false), null)
  assert.equal(getFavoritesSyncNotice(true, true), null)
  assert.deepEqual(getFavoritesSyncNotice(true, false), {
    messageKey: 'favorites.syncError',
    retryKey: 'favorites.retrySync',
  })
})
