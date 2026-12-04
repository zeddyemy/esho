import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'

import { formatTrackTime, loadYouTubeIframeApi } from '@/lib/youtube-iframe'
import type { YTNamespace } from '@/lib/youtube-iframe'

/* ---------- Minimal fake browser: timers, <head>, script elements ---------- */

class FakeScript {
  src = ''
  async = false
  onerror: (() => void) | null = null
  remove() {
    const index = head.indexOf(this)
    if (index >= 0) head.splice(index, 1)
  }
}

let head: Array<FakeScript> = []
let timers = new Map<number, () => void>()
let nextTimer = 1

const fakeWindow = {
  YT: undefined as YTNamespace | undefined,
  onYouTubeIframeAPIReady: undefined as (() => void) | undefined,
  setTimeout: (fn: () => void) => {
    const id = nextTimer++
    timers.set(id, fn)
    return id
  },
  clearTimeout: (id?: number) => {
    if (id !== undefined) timers.delete(id)
  },
}

const fakeDocument = {
  createElement: () => new FakeScript(),
  head: { appendChild: (script: FakeScript) => head.push(script) },
  querySelector: (selector: string) => head.find((s) => selector === `script[src="${s.src}"]`) ?? null,
}

Object.assign(globalThis, { window: fakeWindow, document: fakeDocument })

/** Fires every pending timer (the load timeout). */
const runTimers = () => {
  const due = [...timers.values()]
  timers.clear()
  for (const fn of due) fn()
}

const fakeYT = { Player: class {} } as unknown as YTNamespace

/** Lets the API "arrive": defines window.YT and calls the ready callback. */
const apiArrives = () => {
  fakeWindow.YT = fakeYT
  fakeWindow.onYouTubeIframeAPIReady?.()
}

describe('loadYouTubeIframeApi', () => {
  beforeEach(() => {
    head = []
    timers = new Map()
    fakeWindow.YT = undefined
    fakeWindow.onYouTubeIframeAPIReady = undefined
  })

  it('inserts one script and resolves when the API is ready', async () => {
    const first = loadYouTubeIframeApi(1000)
    assert.equal(loadYouTubeIframeApi(1000), first, 'concurrent calls share one load')
    assert.equal(head.length, 1)
    assert.equal(head[0].src, 'https://www.youtube.com/iframe_api')
    apiArrives()
    assert.equal(await first, fakeYT)
    assert.equal(timers.size, 0, 'timeout cleared')
    assert.equal(await loadYouTubeIframeApi(), fakeYT)
  })

  it('a timeout removes the failed script and callback; a retry inserts a fresh script', async () => {
    const first = loadYouTubeIframeApi(1000)
    const failedScript = head[0]
    runTimers()
    await assert.rejects(first, /timed out/)
    assert.equal(head.length, 0, 'failed script removed')
    assert.equal(failedScript.onerror, null)
    assert.equal(fakeWindow.onYouTubeIframeAPIReady, undefined, 'callback cleared')

    const retry = loadYouTubeIframeApi(1000)
    assert.notEqual(retry, first)
    assert.equal(head.length, 1)
    assert.notEqual(head[0], failedScript, 'a new script element')
    apiArrives()
    assert.equal(await retry, fakeYT)
  })

  it('a script error removes the script so a retry can load again', async () => {
    const first = loadYouTubeIframeApi(1000)
    head[0].onerror?.()
    await assert.rejects(first, /failed to load/)
    assert.equal(head.length, 0)
    assert.equal(timers.size, 0)

    const retry = loadYouTubeIframeApi(1000)
    assert.equal(head.length, 1)
    apiArrives()
    assert.equal(await retry, fakeYT)
  })

  it('a late error from attempt 1 does not cancel attempt 2', async () => {
    const first = loadYouTubeIframeApi(1000)
    const lateError = head[0].onerror
    runTimers()
    await assert.rejects(first, /timed out/)

    const second = loadYouTubeIframeApi(1000)
    const secondScript = head[0]
    lateError?.()
    assert.equal(loadYouTubeIframeApi(1000), second, 'attempt 2 is still the pending load')
    assert.deepEqual(head, [secondScript], 'attempt 2 script untouched')
    assert.equal(timers.size, 1, 'attempt 2 timeout still armed')

    apiArrives()
    assert.equal(await second, fakeYT)
  })

  it('keeps and calls a ready callback set by someone else', async () => {
    let calls = 0
    fakeWindow.onYouTubeIframeAPIReady = () => calls++
    const load = loadYouTubeIframeApi(1000)
    apiArrives()
    await load
    assert.equal(calls, 1)
  })
})

describe('formatTrackTime', () => {
  it('formats minutes and hours', () => {
    assert.equal(formatTrackTime(0), '0:00')
    assert.equal(formatTrackTime(187.9), '3:07')
    assert.equal(formatTrackTime(3729), '1:02:09')
    assert.equal(formatTrackTime(Number.NaN), '0:00')
    assert.equal(formatTrackTime(-4), '0:00')
  })
})
