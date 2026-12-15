import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { pickPreviewFront } from '@/server/front-preview'
import type { FrontRecord } from '@/server/front-host'

const swe: FrontRecord = { slug: 'swe', name: 'SWE', host: null, enabled: false, indexable: false, settings: {} }
const admin = { id: 'admin' }

/** Fakes that record whether the session and the database were asked at all. */
function deps(overrides: { cookie?: string; allowPreview?: boolean; signedIn?: boolean; fronts?: Array<FrontRecord> } = {}) {
  const calls = { getAdmin: 0, readFront: 0 }
  return {
    calls,
    input: {
      allowPreview: overrides.allowPreview ?? true,
      cookie: overrides.cookie,
      getAdmin: () => {
        calls.getAdmin++
        return Promise.resolve(overrides.signedIn === false ? null : admin)
      },
      readFront: (_admin: typeof admin, slug: string) => {
        calls.readFront++
        return Promise.resolve((overrides.fronts ?? [swe]).find((f) => f.slug === slug) ?? null)
      },
    },
  }
}

describe('pickPreviewFront', () => {
  it('ignores everything without a cookie, and does not check the session', async () => {
    const d = deps()
    assert.equal(await pickPreviewFront(d.input), null)
    assert.deepEqual(d.calls, { getAdmin: 0, readFront: 0 })
  })

  it('ignores the cookie when the caller does not allow preview', async () => {
    const d = deps({ cookie: 'swe', allowPreview: false })
    assert.equal(await pickPreviewFront(d.input), null)
    assert.deepEqual(d.calls, { getAdmin: 0, readFront: 0 })
  })

  it('ignores the cookie when nobody is signed in', async () => {
    const d = deps({ cookie: 'swe', signedIn: false })
    assert.equal(await pickPreviewFront(d.input), null)
    assert.equal(d.calls.readFront, 0)
  })

  it('ignores the cookie when the sign-in check fails', async () => {
    const d = deps({ cookie: 'swe' })
    d.input.getAdmin = () => Promise.reject(new Error('auth down'))
    assert.equal(await pickPreviewFront(d.input), null)
  })

  it('returns nothing for an unknown front, even for the admin', async () => {
    const d = deps({ cookie: 'nope' })
    assert.equal(await pickPreviewFront(d.input), null)
    assert.equal(d.calls.readFront, 1)
  })

  it('returns the front for a signed-in admin, even when it is switched off', async () => {
    const d = deps({ cookie: 'swe' })
    assert.deepEqual(await pickPreviewFront(d.input), swe)
  })

  it('ignores Main and badly formed values without asking anyone', async () => {
    for (const cookie of ['main', 'SWE', '../x', '', 'a']) {
      const d = deps({ cookie })
      assert.equal(await pickPreviewFront(d.input), null, cookie)
      assert.equal(d.calls.getAdmin, 0, cookie)
    }
  })

  it('treats a failed read as no preview', async () => {
    const d = deps({ cookie: 'swe' })
    d.input.readFront = () => Promise.reject(new Error('db down'))
    assert.equal(await pickPreviewFront(d.input), null)
  })
})
