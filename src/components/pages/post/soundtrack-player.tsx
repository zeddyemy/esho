import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUpRight, LoaderCircle, Pause, Play, X } from 'lucide-react'

import { useMotionLevel } from '@/components/ui/custom/motion-level'
import { parseYouTubeUrl } from '@/lib/soundtrack'
import { YT_STATE, loadYouTubeIframeApi } from '@/lib/youtube-iframe'
import { cn } from '@/lib/utils'
import type { YTPlayer } from '@/lib/youtube-iframe'
import type { PostSoundtrack } from '@/types'

type Status = 'idle' | 'loading' | 'playing' | 'buffering' | 'paused' | 'ended' | 'error'

/** How long to wait for playback to begin after asking (browsers may block it). */
const START_WATCHDOG_MS = 4000
const READY_TIMEOUT_MS = 15000

function errorMessage(code: number): string {
  if (code === 101 || code === 150 || code === 153) return 'The artist does not allow this song to play on other sites.'
  if (code === 100) return 'This song is no longer available on YouTube.'
  if (code === 2) return 'This song link no longer works.'
  if (code === 5) return 'This song cannot play in this browser.'
  return 'This song cannot play here right now.'
}

/**
 * YouTube's Required Minimum Functionality: more than half of the player must
 * be on screen before playback is started from script.
 */
const MIN_VISIBLE = 0.5

/** Only dock the floating player on desktop screens so phones keep the article clear. */
const DESKTOP_DOCK_QUERY = '(min-width: 1024px)'

/** Share of the element's area inside the viewport (0 to 1). */
function visibleFraction(el: Element | null): number {
  if (!el) return 0
  const rect = el.getBoundingClientRect()
  const area = rect.width * rect.height
  if (area <= 0) return 0
  const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0))
  const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))
  return (width * height) / area
}

/** Destroys a player without letting a half-initialised one throw. */
function destroyQuietly(player: YTPlayer | null) {
  try {
    player?.destroy()
  } catch {
    // Not ready yet; removing its iframe (below) is enough.
  }
}

const iconButton =
  'inline-flex shrink-0 cursor-pointer items-center justify-center transition-colors disabled:cursor-default disabled:opacity-50'

/**
 * Editorial soundtrack bar for an article. Never autoplays and loads nothing
 * from YouTube until the visitor presses Play. Then a real, visible YouTube
 * player (at least 200x200, with YouTube's own controls) opens under the
 * song details. On desktop screens (1024px and wider), when half of the
 * player's slot scrolls out of view, that same player docks to the
 * bottom-right corner with CSS only (the iframe is never moved, so playback
 * is not interrupted). On smaller screens, it stays inline in the article so
 * it never blocks reading. Playback is only started from script while more
 * than half of the player is on screen.
 */
export default function SoundtrackPlayer({
  soundtrack,
  whatsappVisible,
}: {
  soundtrack: PostSoundtrack
  /** Lifts the docked player above the floating WhatsApp button. */
  whatsappVisible: boolean
}) {
  const track = parseYouTubeUrl(soundtrack.youtubeUrl)
  const animated = useMotionLevel() !== 'none'

  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  /** Shown when the browser held back the first start. */
  const [hint, setHint] = useState<string | null>(null)
  /** True from Play until Close (or an error): the visible player is open. */
  const [active, setActive] = useState(false)
  /** True on desktop viewports (1024px and wider), where corner docking is allowed. */
  const [canDock, setCanDock] = useState(false)
  /** More than half of the player's slot in the article is on screen (otherwise the player docks on desktop). */
  const [slotInView, setSlotInView] = useState(true)

  const barRef = useRef<HTMLElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const mountRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const timers = useRef<{ ready?: number; start?: number }>({})
  /** Bumped on every Play attempt and on Close/error/unmount; callbacks from older attempts are ignored. */
  const attemptRef = useRef(0)

  const clearTimer = (name: 'ready' | 'start') => {
    window.clearTimeout(timers.current[name])
    timers.current[name] = undefined
  }

  /** Ends the current attempt: no callback from it can act after this, and its player is gone. */
  const invalidate = useCallback(() => {
    attemptRef.current += 1
    clearTimer('ready')
    clearTimer('start')
    const player = playerRef.current
    playerRef.current = null
    destroyQuietly(player)
    mountRef.current?.replaceChildren()
  }, [])

  const fail = useCallback(
    (message: string) => {
      invalidate()
      setReady(false)
      setHint(null)
      setStatus('error')
      setError(message)
      setActive(false)
      setSlotInView(true)
    },
    [invalidate],
  )

  const close = () => {
    const bar = barRef.current
    const before = bar?.getBoundingClientRect()
    flushSync(() => {
      invalidate()
      setReady(false)
      setHint(null)
      setStatus('idle')
      setActive(false)
      setSlotInView(true)
    })
    // Closing while docked collapses the player's slot above the screen. If the
    // browser did not keep the reading position (no scroll anchoring), do it here.
    if (!bar || !before || before.bottom > 0) return
    const after = bar.getBoundingClientRect()
    const shrunk = before.height - after.height
    if (shrunk > 0 && Math.abs(after.top - before.top) < 1) window.scrollBy({ top: -shrunk, behavior: 'instant' })
  }

  /** If the browser blocks the start (common on iPhone), ask the visitor to press play on the video itself. */
  const watchStart = useCallback((attempt: number) => {
    clearTimer('start')
    timers.current.start = window.setTimeout(() => {
      if (attempt !== attemptRef.current) return
      const state = playerRef.current?.getPlayerState()
      if (state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING) return
      setStatus('paused')
      setHint('Your browser held the song back. Press play on the video to start it.')
    }, START_WATCHDOG_MS)
  }, [])

  const play = async () => {
    const existing = playerRef.current
    if (existing && ready) {
      const iframe = mountRef.current?.querySelector('iframe') ?? null
      // On desktop, if not visible enough (e.g. scrolled before the observer caught up), dock it first, then check again.
      if (canDock && visibleFraction(iframe) <= MIN_VISIBLE) flushSync(() => setSlotInView(false))
      if (visibleFraction(iframe) > MIN_VISIBLE) {
        existing.playVideo()
        watchStart(attemptRef.current)
      } else {
        setStatus('paused')
        setHint('The player is ready. Press play on the video to start it.')
      }
      return
    }
    if (status === 'loading' || !track) return

    const attempt = ++attemptRef.current
    const isCurrent = () => attempt === attemptRef.current
    setError(null)
    setHint(null)
    setStatus('loading')
    setActive(true)

    let YT
    try {
      YT = await loadYouTubeIframeApi(READY_TIMEOUT_MS)
    } catch {
      if (isCurrent()) fail('The player could not load.')
      return
    }
    const container = mountRef.current
    if (!isCurrent() || !container) return

    const host = document.createElement('div')
    container.replaceChildren(host)
    timers.current.ready = window.setTimeout(() => {
      if (isCurrent()) fail('The player could not load.')
    }, READY_TIMEOUT_MS)

    // Kept right away (not only on ready) so Close or unmount can destroy it while it loads.
    playerRef.current = new YT.Player(host, {
      videoId: track.videoId,
      host: 'https://www.youtube-nocookie.com',
      width: '100%',
      height: '100%',
      playerVars: {
        // Started from onReady instead, and only while the player is visible.
        autoplay: 0,
        controls: 1,
        fs: 0,
        iv_load_policy: 3,
        playsinline: 1,
        rel: 0,
        origin: window.location.origin,
      },
      events: {
        onReady: ({ target }) => {
          if (!isCurrent()) return destroyQuietly(target)
          clearTimer('ready')
          setReady(true)
          const iframe = container.querySelector('iframe')
          iframe?.setAttribute('title', `YouTube player: ${soundtrack.title} by ${soundtrack.artist}`)
          // Docked or in view, the player is on screen. Otherwise leave the start to the visitor.
          if (visibleFraction(iframe) > MIN_VISIBLE) {
            target.playVideo()
            watchStart(attempt)
          } else {
            setStatus('paused')
            setHint('The player is ready. Press play on the video to start it.')
          }
        },
        onStateChange: ({ data }) => {
          if (!isCurrent()) return
          if (data === YT_STATE.PLAYING) {
            clearTimer('start')
            setHint(null)
            setStatus('playing')
          } else if (data === YT_STATE.BUFFERING) setStatus('buffering')
          else if (data === YT_STATE.PAUSED) setStatus('paused')
          else if (data === YT_STATE.ENDED) setStatus('ended')
        },
        onError: ({ data }) => {
          if (isCurrent()) fail(errorMessage(data))
        },
      },
    })
  }

  const pause = () => {
    if (!ready) return
    playerRef.current?.pauseVideo()
    clearTimer('start')
    setStatus('paused')
  }

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(DESKTOP_DOCK_QUERY)
    const sync = () => setCanDock(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  // On desktop screens (1024px and wider), track whether more than half of the
  // player's slot is on screen and dock it to the bottom-right corner when not.
  // Combines IntersectionObserver with passive scroll/resize measurement so crossing
  // exactly 50% (e.g. 50.05% -> 50.0%) can never stay in the same threshold bucket.
  useEffect(() => {
    const slot = slotRef.current
    if (!active || !canDock || !slot) {
      setSlotInView(true)
      return
    }
    const sync = () => setSlotInView(visibleFraction(slot) > MIN_VISIBLE)
    sync()
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync, { passive: true })
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => setSlotInView(Math.min(entry.intersectionRatio, visibleFraction(slot)) > MIN_VISIBLE),
            { threshold: [0, 0.25, MIN_VISIBLE, 0.51, 0.75, 1] },
          )
        : null
    observer?.observe(slot)
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [active, canDock])

  useEffect(() => invalidate, [invalidate])

  if (!track) return null

  const youtubeLabel = track.music ? 'YouTube Music' : 'YouTube'
  const links = [
    { label: youtubeLabel, href: soundtrack.youtubeUrl },
    { label: 'Spotify', href: soundtrack.spotifyUrl },
    { label: 'Apple Music', href: soundtrack.appleMusicUrl },
  ].filter((l) => l.href)

  const isPlaying = status === 'playing' || status === 'buffering'
  const loading = status === 'loading'
  const docked = active && canDock && !slotInView
  const playLabel = `Play ${soundtrack.title} by ${soundtrack.artist}`
  const toggleLabel = loading ? 'Loading the player' : isPlaying ? 'Pause' : playLabel
  const toggle = () => (isPlaying ? pause() : void play())

  const spinner = (size: string) => <LoaderCircle className={cn(size, animated && 'animate-spin')} strokeWidth={1.75} />
  const toggleIcon = (size: string) =>
    loading ? spinner(size) : isPlaying ? <Pause className={size} strokeWidth={1.75} /> : <Play className={size} strokeWidth={1.75} />

  return (
    <section ref={barRef} aria-label="Soundtrack" className="border-y border-line-strong py-5">
      <div className="flex items-start gap-4">
        <button
          type="button"
          onClick={toggle}
          disabled={loading}
          aria-label={toggleLabel}
          aria-busy={loading || undefined}
          className={cn(iconButton, 'size-12 bg-ink text-paper hover:bg-cobalt hover:text-cobalt-ink')}
        >
          {toggleIcon('size-5')}
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-meta text-mute uppercase">Soundtrack</p>
          <p className="mt-1 font-display text-lg leading-snug break-words text-ink">{soundtrack.title}</p>
          <p className="text-sm break-words text-ink-2">{soundtrack.artist}</p>
          {soundtrack.note ? <p className="mt-2 text-sm leading-relaxed break-words text-mute">{soundtrack.note}</p> : null}
        </div>

        {active ? (
          <button
            type="button"
            onClick={close}
            aria-label="Close the player"
            className={cn(iconButton, 'size-10 border border-line-strong text-ink-2 hover:border-ink hover:text-ink')}
          >
            <X className="size-4" strokeWidth={1.75} />
          </button>
        ) : null}
      </div>

      <div className="sm:pl-16">
        {/*
          The player's slot keeps its size in the article while the player is
          docked, so the page does not jump. The frame inside switches between
          filling the slot and `position: fixed`; the iframe itself never moves.
        */}
        <div ref={slotRef} className={active ? 'relative mt-5 aspect-video min-h-[200px] w-full max-w-[28rem]' : 'hidden'}>
          <div
            role={docked ? 'region' : undefined}
            aria-label={docked ? 'Soundtrack player' : undefined}
            className={
              docked
                ? cn(
                    'fixed right-6 z-40 w-[22.5rem] border border-line-strong bg-paper shadow-[0_12px_40px_rgb(17_18_20/0.18)]',
                    whatsappVisible ? 'bottom-[5.5rem]' : 'bottom-6',
                  )
                : 'absolute inset-0'
            }
          >
            {docked ? (
              <div className="flex items-center gap-3 border-b border-line-strong p-2">
                <button
                  type="button"
                  onClick={toggle}
                  disabled={loading}
                  aria-label={toggleLabel}
                  className={cn(iconButton, 'size-9 bg-ink text-paper hover:bg-cobalt hover:text-cobalt-ink')}
                >
                  {toggleIcon('size-4')}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{soundtrack.title}</p>
                  <p className="truncate text-xs text-mute">{soundtrack.artist}</p>
                </div>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close the player"
                  className={cn(iconButton, 'size-9 text-mute hover:text-ink')}
                >
                  <X className="size-4" strokeWidth={1.75} />
                </button>
              </div>
            ) : null}
            <div className={cn('bg-black', docked ? 'aspect-video min-h-[200px] w-full' : 'size-full')}>
              <div ref={mountRef} className="size-full [&>iframe]:block [&>iframe]:size-full" />
            </div>
          </div>
        </div>

        <div aria-live="polite">
          {hint && status !== 'error' ? <p className="mt-3 text-sm text-mute">{hint}</p> : null}
          {status === 'error' && error ? (
            <p className="mt-4 text-sm text-ink-2">
              {error}{' '}
              <a
                href={soundtrack.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-cobalt underline underline-offset-4"
              >
                Open in {youtubeLabel}
                <ArrowUpRight className="size-3.5" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </p>
          ) : null}
        </div>

        {links.length ? (
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {links.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-mute transition-colors hover:text-ink"
                >
                  {link.label}
                  <ArrowUpRight className="size-3.5" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}
