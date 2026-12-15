import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { DEFAULT_APPEARANCE, normalizeAppearance } from '@/lib/appearance'
import { appearanceSchema } from '@/lib/schemas/appearance'

describe('homepage portrait shape', () => {
  it('uses a circle for an existing site without changing its other choices', () => {
    const saved = { accent: 'emerald', motion: 'none', headingWeight: 500 }
    assert.deepEqual(normalizeAppearance(saved), { ...DEFAULT_APPEARANCE, ...saved, portraitShape: 'circle' })
  })

  it('round-trips a square and a subsequent switch back to a circle', () => {
    for (const portraitShape of ['square', 'circle']) {
      const saved = appearanceSchema.parse({ ...DEFAULT_APPEARANCE, portraitShape })
      assert.equal(normalizeAppearance(saved).portraitShape, portraitShape)
    }
  })

  it('rejects invalid saves and falls back safely for stale data', () => {
    const invalid = { ...DEFAULT_APPEARANCE, portraitShape: 'triangle' }
    assert.equal(appearanceSchema.safeParse(invalid).success, false)
    assert.equal(normalizeAppearance(invalid).portraitShape, 'circle')
  })
})
